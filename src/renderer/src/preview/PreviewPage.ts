import { ComponentExpander, type MarkdownRenderer } from '@shared/components/ComponentExpander'
import { ComponentSet } from '@shared/components/ComponentSet'
import { Commands } from '@shared/commands/commands'
import { DEFAULT_KEYBINDINGS } from '@shared/keybindings/defaults'
import { KeybindingResolver } from '@shared/keybindings/KeybindingResolver'
import type { PreviewBridge } from '@shared/ipc/bridge'
import type {
  PageExportOptions,
  PreviewAppearance,
  PreviewInitialState
} from '@shared/ipc/contract'
import { parseLinkTarget } from '@shared/links/LinkTarget'
import { slugify } from '@shared/markdown/headingSlug'
import { DocumentResources } from '@shared/preview/DocumentResources'
import { MarkdownItRenderer } from '@shared/preview/MarkdownItRenderer'
import type { SourceScrollPosition } from '@shared/preview/ScrollMap'
import { CodeHighlighter } from '@shared/syntax/CodeHighlighter'
import { tokenClasses } from '@shared/syntax/tokenClasses'
import { languages } from '@codemirror/language-data'
import { UserStyleController } from '../settings/UserStyleController'
import { PageExport } from './PageExport'
import { PreviewView } from './PreviewView'

/**
 * The preview page's composition root, and its whole job: render the document
 * (components expanded, then Markdown to HTML) whenever the text or the
 * components change, keep the user's preview.css applied, and follow the
 * editor's scrolling (PreviewScroller), and mark the block that holds the
 * editor's cursor (CursorMarker).
 *
 * Rendering happens here, in the preview's own process, so typing in the
 * editor never waits for it.
 *
 * The same page, hidden, renders documents for export: then it renders once,
 * and sends back the page as a standalone file (PageExport).
 */
export class PreviewPage {
  private readonly view: PreviewView
  private readonly userStyles: UserStyleController
  /** Code blocks coloured as in the editor, with the editor's parsers. */
  private readonly code = new CodeHighlighter(languages, tokenClasses)
  private markdown: MarkdownRenderer
  /** Whether `markdown` renders math (markdown.math.enabled). */
  private math: boolean
  private text: string
  private components: ComponentSet
  /** Where the document's images are: its folder. */
  private resources: DocumentResources

  static async create(bridge: PreviewBridge, root: HTMLElement): Promise<PreviewPage> {
    const initial = await bridge.invoke('preview:getInitialState')
    return new PreviewPage(bridge, root, initial)
  }

  private constructor(bridge: PreviewBridge, root: HTMLElement, initial: PreviewInitialState) {
    this.text = initial.text
    this.math = initial.math
    this.markdown = this.createRenderer()
    this.components = ComponentSet.fromSources(initial.components)
    const toggleAlwaysOnTop = Commands.toggleAlwaysOnTop.id
    this.view = new PreviewView(root, initial.os, {
      pinned: initial.pinned,
      shortcut: new KeybindingResolver(DEFAULT_KEYBINDINGS, initial.os)
        .primaryFor(toggleAlwaysOnTop)
        ?.toLabel(initial.os),
      onToggle: () => void bridge.invoke('preview:executeCommand', toggleAlwaysOnTop)
    })
    this.view.setDocument(initial.document)
    this.resources = new DocumentResources(initial.document.filePath)
    this.view.setEnvironment(initial.environment)
    this.userStyles = new UserStyleController(initial.styles)
    this.setAppearance(initial.appearance)
    // An export is read in either scheme, or printed: its diagrams are drawn for white.
    if (initial.export) this.view.diagrams.setScheme('light')
    this.view.cursor.show(initial.cursor)
    this.render()
    this.view.scrolling.follow(initial.scroll, false)

    bridge.on('preview:text', (text, scroll, cursor) => {
      this.text = text
      this.view.cursor.show(cursor)
      this.render(scroll)
    })
    bridge.on('preview:cursor', (line) => this.view.cursor.show(line))
    bridge.on('preview:scroll', (scroll) => this.view.scrolling.follow(scroll))
    this.view.scrolling.onDidScroll((scroll) => void bridge.invoke('preview:didScroll', scroll))
    this.view.onDidDoubleClick((target) => void bridge.invoke('preview:revealInEditor', target))
    this.view.onDidClickTask((toggle) => void bridge.invoke('preview:setTask', toggle))
    this.view.onDidClickLink((href) => {
      const target = parseLinkTarget(href)
      if (target?.kind !== 'heading') return void bridge.invoke('preview:openLink', href)
      // An anchor written as the heading reads ("#Getting Started") finds it too.
      if (!this.view.revealId(target.fragment)) this.view.revealId(slugify(target.fragment))
    })
    // A code block's parser loaded after its first render: show it coloured.
    this.code.onDidLoad(() => this.render())
    bridge.on('preview:components', (sources) => {
      this.components = ComponentSet.fromSources(sources)
      this.render()
    })
    bridge.on('preview:styles', (sheets) => this.userStyles.apply(sheets))
    bridge.on('preview:document', (document) => {
      // Saved elsewhere, or for the first time: relative images now point there.
      this.view.setDocument(document)
      this.resources = new DocumentResources(document.filePath)
      this.render()
    })
    bridge.on('preview:environment', (name) => this.view.setEnvironment(name))
    bridge.on('preview:pinned', (pinned) => this.view.setPinned(pinned))
    bridge.on('preview:appearance', (appearance) => this.setAppearance(appearance))
    bridge.on('preview:math', (math) => {
      if (math === this.math) return
      this.math = math
      this.markdown = this.createRenderer()
      this.render()
    })

    if (initial.export) void this.export(bridge, initial, initial.export)
  }

  /** Read by workbench.css as in the editor (AppearanceController). */
  private setAppearance(appearance: PreviewAppearance): void {
    const root = document.documentElement
    root.dataset.accent = appearance.accent
    root.style.setProperty('--ui-scale', String(appearance.uiScale))
  }

  /** An export page's one job: the document as a standalone page, back to main. */
  private async export(
    bridge: PreviewBridge,
    initial: PreviewInitialState,
    options: PageExportOptions
  ): Promise<void> {
    // Code in a language not loaded yet rendered plain: wait for its parser.
    await this.code.whenLoaded()
    this.render()
    await this.view.diagrams.whenDrawn()
    const title = initial.document.displayName.replace(/\.[^.]+$/, '')
    const html = await new PageExport(
      this.view,
      (url) => bridge.invoke('preview:readImage', url),
      (url) => bridge.invoke('preview:readFont', url)
    ).build(title, initial.environment, options)
    await bridge.invoke('preview:exported', html)
  }

  /**
   * Marks each block with its lines in the document, for the scroll sync, gives
   * headings ids, for links to them, highlights code blocks, leaves diagrams
   * to draw, and renders math if the setting says so.
   */
  private createRenderer(): MarkdownRenderer {
    return new MarkdownItRenderer({
      sourceMarkers: true,
      headingIds: true,
      highlight: (code, language) => this.code.highlight(code, language),
      math: this.math ? 'html' : undefined,
      diagrams: true
    })
  }

  /** `scroll`: where the editor stands in the text, when known. */
  private render(scroll: SourceScrollPosition | null = null): void {
    // Problems (unknown components...) are already underlined in the editor;
    // here the faulty parts simply render empty.
    const { html, styles } = new ComponentExpander(this.components, this.markdown).expand(this.text)
    this.view.show(html, styles, this.resources)
    this.view.cursor.rendered()
    this.view.scrolling.rendered(lineCount(this.text), scroll)
  }
}

/** As the editor counts them: a text ending with a line break has an empty last line. */
function lineCount(text: string): number {
  let count = 1
  for (let i = text.indexOf('\n'); i >= 0; i = text.indexOf('\n', i + 1)) count++
  return count
}
