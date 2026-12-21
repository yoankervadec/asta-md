import { languages } from '@codemirror/language-data'
import type { Extension } from '@codemirror/state'
import { EditorView, ViewPlugin } from '@codemirror/view'
import { ComponentExpander } from '@shared/components/ComponentExpander'
import type { AstaBridge } from '@shared/ipc/bridge'
import { splitFrontMatter } from '@shared/markdown/frontMatter'
import { DocumentResources } from '@shared/preview/DocumentResources'
import { MarkdownItRenderer } from '@shared/preview/MarkdownItRenderer'
import { CodeHighlighter } from '@shared/syntax/CodeHighlighter'
import { tokenClasses } from '@shared/syntax/tokenClasses'
import type { ComponentStore } from '../components/ComponentStore'
import type { DocumentSession } from '../document/DocumentSession'
import type { EditorController } from '../editor/EditorController'
import type { SettingsStore } from '../settings/SettingsStore'
import { copiedMarkdown } from './copiedMarkdown'
import { RichHtml } from './RichHtml'

/** A copy read before it happens: its text, and the Markdown to render. */
interface PreparedCopy {
  readonly event: Event
  readonly text: string
  /** The document's front matter (for components' `{{ doc.* }}`), then the copied Markdown. */
  readonly source: string
  readonly inline: boolean
}

/**
 * Copy and Cut in a Markdown document put rich text on the clipboard beside
 * the plain text (markdown.copyRichText): each app takes the one it reads.
 * Mail and word processors get the text as the preview shows it, Markdown
 * editors and terminals the Markdown as typed.
 *
 * The editor keeps doing the copy itself (its text, the whole line when
 * nothing is selected); this only adds the HTML. The selection is read before
 * the editor's handler runs (a cut removes it), and the HTML is added after
 * it, as the event bubbles out of the editor. It is rendered here, at once,
 * with the preview's renderer, components and code colours (copiedMarkdown
 * decides what to render, RichHtml makes it what those apps keep).
 *
 * Images from disk are read by main: when there are any, the copy first goes
 * without them, and main puts the full HTML on the clipboard a moment later,
 * unless something else was copied in between.
 */
export class RichCopy {
  private readonly code = new CodeHighlighter(languages, tokenClasses)
  /** By markdown.math.enabled: math as MathML, which needs no stylesheet. */
  private readonly renderers = new Map<boolean, MarkdownItRenderer>()
  private prepared: PreparedCopy | undefined
  /** Set while "Copy as Markdown" copies: plain text only. */
  private plainOnly = false
  private editor: EditorController | undefined
  /** Where the document is, for its images. */
  private document: DocumentSession | undefined

  constructor(
    private readonly bridge: AstaBridge,
    private readonly settings: SettingsStore,
    private readonly components: ComponentStore
  ) {}

  attach(editor: EditorController, document: DocumentSession): void {
    this.editor = editor
    this.document = document
  }

  /** To pass to the EditorController, in Markdown documents only. */
  extension(): Extension {
    const prepare = (event: ClipboardEvent, view: EditorView): void => this.prepare(event, view)
    return [
      // Observers run before the editor's own copy handler.
      EditorView.domEventObservers({ copy: prepare, cut: prepare }),
      ViewPlugin.define((view) => {
        const finish = (event: Event): void => this.finish(event as ClipboardEvent)
        view.dom.addEventListener('copy', finish)
        view.dom.addEventListener('cut', finish)
        return {
          destroy: () => {
            view.dom.removeEventListener('copy', finish)
            view.dom.removeEventListener('cut', finish)
          }
        }
      })
    ]
  }

  /** Copies the selection as plain text only, whatever the setting says. */
  copyAsMarkdown(): void {
    this.editor?.focus()
    this.plainOnly = true
    try {
      document.execCommand('copy')
    } finally {
      this.plainOnly = false
    }
  }

  private prepare(event: ClipboardEvent, view: EditorView): void {
    this.prepared = undefined
    if (this.plainOnly || !this.settings.current['markdown.copyRichText']) return
    const copied = copiedMarkdown(view.state)
    if (!copied) return
    const text = view.state.doc.toString()
    const frontMatter = text.slice(0, splitFrontMatter(text).bodyFrom)
    this.prepared = {
      event,
      text: copied.text,
      // The line break keeps a copy starting with "---" from reading as front matter.
      source: `${frontMatter}\n${copied.markdown}`,
      inline: copied.inline
    }
  }

  private finish(event: ClipboardEvent): void {
    const prepared = this.prepared
    this.prepared = undefined
    // The editor took the copy (it put its text there): add the HTML.
    if (prepared?.event !== event || !event.defaultPrevented || !event.clipboardData) return
    const rich = this.render(prepared)
    event.clipboardData.setData('text/html', rich.html())
    if (rich.localImages.length > 0) void this.embedImages(prepared.text, rich)
  }

  private render(prepared: PreparedCopy): RichHtml {
    // Components' styles stay out: those apps drop stylesheets.
    const { html } = new ComponentExpander(
      this.components.current.components,
      this.renderer(this.settings.current['markdown.math.enabled'])
    ).expand(prepared.source)
    return new RichHtml(
      html,
      new DocumentResources(this.document?.current.filePath ?? null),
      prepared.inline
    )
  }

  private renderer(math: boolean): MarkdownItRenderer {
    let renderer = this.renderers.get(math)
    if (!renderer) {
      renderer = new MarkdownItRenderer({
        highlight: (code, language) => this.code.highlight(code, language),
        math: math ? 'mathml' : undefined
      })
      this.renderers.set(math, renderer)
    }
    return renderer
  }

  private async embedImages(text: string, rich: RichHtml): Promise<void> {
    const images = new Map(
      await Promise.all(
        rich.localImages.map(
          async (url) => [url, await this.bridge.invoke('clipboard:readImage', url)] as const
        )
      )
    )
    await this.bridge.invoke('clipboard:addImages', text, rich.html(images))
  }
}
