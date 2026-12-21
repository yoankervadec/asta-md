import type { AstaBridge } from '@shared/ipc/bridge'
import type { DocumentContent, InitialWindowState } from '@shared/ipc/contract'
import { DEFAULT_KEYBINDINGS } from '@shared/keybindings/defaults'
import { KeybindingResolver } from '@shared/keybindings/KeybindingResolver'
import type { OperatingSystem } from '@shared/keybindings/KeySequence'
import { isSettingsFilePath } from '@shared/settings/settingsDocument'
import { RichCopy } from '../clipboard/RichCopy'
import { CommandBar } from '../commandBar/CommandBar'
import { CommandRegistry, type CommandContribution } from '../commands/CommandRegistry'
import { ComponentCommands } from '../commands/ComponentCommands'
import { QuickFixCommands } from '../commands/QuickFixCommands'
import { DocumentCommands } from '../commands/DocumentCommands'
import { EditorCommands } from '../commands/EditorCommands'
import { EnvironmentCommands } from '../commands/EnvironmentCommands'
import { FormatCommands } from '../commands/FormatCommands'
import { NavigationCommands } from '../commands/NavigationCommands'
import { RecentFileCommands } from '../commands/RecentFileCommands'
import { ViewCommands } from '../commands/ViewCommands'
import { ComponentStore } from '../components/ComponentStore'
import { DocumentSession } from '../document/DocumentSession'
import { baseExtensions } from '../editor/baseExtensions'
import { ComponentAssist } from '../editor/ComponentAssist'
import { autoCloseComponentTags } from '../editor/closingTags'
import { EditorController } from '../editor/EditorController'
import { EditorLanguage } from '../editor/EditorLanguage'
import { EditorOptions } from '../editor/EditorOptions'
import { EditorScroller } from '../editor/EditorScroller'
import { EditorStatus } from '../editor/EditorStatus'
import { ImagePaster } from '../editor/ImagePaster'
import { LinkAssist } from '../editor/LinkAssist'
import { LinkFollower } from '../editor/LinkFollower'
import { SectionTrail } from '../editor/SectionTrail'
import { foldFrontMatter } from '../editor/frontMatter'
import { settingsAssist } from '../editor/settingsAssist'
import { autoSurround } from '../editor/surround'
import { DocumentEnvironment } from '../environment/DocumentEnvironment'
import { DocumentFormatter } from '../format/DocumentFormatter'
import { ContextKeyService } from '../keybindings/ContextKeyService'
import { Notice } from '../notice/Notice'
import { KeybindingService } from '../keybindings/KeybindingService'
import { PreviewSync } from '../preview/PreviewSync'
import { AppearanceController } from '../settings/AppearanceController'
import { SettingsStore } from '../settings/SettingsStore'
import { ShortcutSheet } from '../shortcuts/ShortcutSheet'
import { UserStyleController } from '../settings/UserStyleController'
import { WindowStateStore } from '../window/WindowStateStore'
import { WorkbenchLayout } from './WorkbenchLayout'

/**
 * The renderer's composition root: everything one window needs, created and wired
 * in one place. React components receive the Workbench through context and use its
 * services; they never construct services themselves.
 */
export class Workbench {
  readonly os: OperatingSystem
  readonly commands: CommandRegistry
  readonly contextKeys = new ContextKeyService()
  readonly keybindings: KeybindingService
  /** Which keys run which command; for shortcut labels in the UI. */
  readonly keybindingResolver: KeybindingResolver
  readonly settings: SettingsStore
  readonly components: ComponentStore
  readonly componentAssist: ComponentAssist
  readonly editorOptions: EditorOptions
  /** Markdown, JSON or CSS, from the file name. */
  readonly language: EditorLanguage
  readonly editor: EditorController
  readonly editorStatus: EditorStatus
  /** The headings above the cursor, for the status bar. */
  readonly sectionTrail = new SectionTrail()
  /** The editor's side of the scroll sync: where it is in the text, and following the preview. */
  readonly editorScroller = new EditorScroller()
  /** Cmd+click on a link, and "Open Link". */
  readonly links: LinkFollower
  /** Suggestions while typing a link's destination. */
  readonly linkAssist: LinkAssist
  /** Images pasted or dropped into the document. */
  readonly images: ImagePaster
  /** Rich text beside the Markdown, on Copy and Cut. */
  readonly richCopy: RichCopy
  readonly document: DocumentSession
  readonly environment: DocumentEnvironment
  readonly formatter: DocumentFormatter
  readonly window: WindowStateStore
  readonly layout: WorkbenchLayout
  readonly commandBar: CommandBar
  readonly shortcutSheet: ShortcutSheet
  /** Short messages that go away by themselves. */
  readonly notice = new Notice()
  readonly appearance: AppearanceController
  readonly userStyles: UserStyleController
  readonly previewSync: PreviewSync

  static async create(bridge: AstaBridge): Promise<Workbench> {
    const initial = await bridge.invoke('window:getInitialState')
    return new Workbench(bridge, initial)
  }

  private constructor(bridge: AstaBridge, initial: InitialWindowState) {
    this.os = initial.os
    this.commands = new CommandRegistry(bridge)
    this.settings = new SettingsStore(bridge, initial.settings)
    this.userStyles = new UserStyleController(initial.styles)
    bridge.on('styles:changed', (sheets) => this.userStyles.apply(sheets))
    this.components = new ComponentStore(bridge, initial.components)
    this.componentAssist = new ComponentAssist(this.components)
    this.window = new WindowStateStore(bridge, initial.window)
    this.layout = new WorkbenchLayout(this.settings)

    this.keybindings = new KeybindingService(
      DEFAULT_KEYBINDINGS,
      this.os,
      this.commands,
      this.contextKeys
    )
    this.keybindingResolver = new KeybindingResolver(DEFAULT_KEYBINDINGS, this.os)
    this.editorOptions = new EditorOptions(this.settings)
    this.editorStatus = new EditorStatus()
    this.links = new LinkFollower(bridge, this.os)
    this.images = new ImagePaster(bridge)
    this.linkAssist = new LinkAssist(bridge)
    this.richCopy = new RichCopy(bridge, this.settings, this.components)
    // Components, surrounding, link suggestions, images and rich text: Markdown only.
    // Completion, hovers and checks of settings: the user's settings.json files only.
    this.language = new EditorLanguage(initial.document.filePath, {
      markdown: [
        this.componentAssist.extension(),
        autoCloseComponentTags(() => this.settings.current['editor.autoClosingTags']),
        autoSurround(() => this.settings.current['editor.autoSurround'] !== 'never'),
        this.linkAssist.extension(),
        this.images.extension(),
        this.richCopy.extension()
      ],
      settings: settingsAssist(),
      isSettingsFile: (filePath) => isSettingsFilePath(filePath, initial.dataFolder)
    })
    this.editor = new EditorController(initial.document.content, [
      ...baseExtensions(),
      this.language.extension(),
      this.editorOptions.extension(),
      this.editorStatus.extension(),
      this.sectionTrail.extension(),
      this.editorScroller.extension(),
      this.links.extension(),
      this.keybindings.extension()
    ])
    this.editorOptions.attach(this.editor)
    this.language.attach(this.editor)
    this.componentAssist.attach(this.editor)
    this.links.attach(this.editor)
    this.images.attach(this.editor)
    this.foldFrontMatterIfWanted()
    this.editorStatus.reset(this.editor.state)
    this.sectionTrail.reset(this.editor.state)
    this.document = new DocumentSession(bridge, this.editor, initial.document, initial.dirty)
    this.richCopy.attach(this.editor, this.document)
    // Save As under another extension changes the language.
    this.document.subscribe(() => this.language.setPath(this.document.current.filePath))
    this.environment = new DocumentEnvironment(bridge, this.editor, initial.environment)
    this.appearance = new AppearanceController(this.settings, this.environment)
    this.formatter = new DocumentFormatter(this.editor)
    this.previewSync = new PreviewSync(
      bridge,
      this.editor,
      this.editorScroller,
      this.editorStatus,
      this.window,
      this.settings
    )
    this.commandBar = new CommandBar(this.commands, this.editor, this.keybindingResolver)
    this.shortcutSheet = new ShortcutSheet(this.editor, this.keybindingResolver)
    this.document.addSaveParticipant(() => {
      if (this.language.isMarkdown && this.settings.current['editor.formatOnSave']) {
        this.formatter.format()
      }
    })

    this.registerContextKeys()
    this.registerCommands([
      new DocumentCommands(this.document),
      new EditorCommands(this.editor, this.editorOptions, this.richCopy),
      new FormatCommands(this.formatter, this.language),
      new NavigationCommands(this.editor, this.commandBar, this.links),
      new QuickFixCommands(this.editor, this.commandBar, this.notice),
      new ViewCommands(
        this.commandBar,
        this.layout,
        this.shortcutSheet,
        this.editorStatus,
        this.notice
      ),
      new RecentFileCommands(bridge, this.commandBar),
      new EnvironmentCommands(this.environment, this.document, this.commandBar),
      new ComponentCommands(
        bridge,
        this.components,
        this.componentAssist,
        this.environment,
        this.commandBar
      )
    ])

    // Requests from the main process.
    bridge.handle('command:execute', (id) => this.commands.executeLocal(id))
    bridge.handle('document:getSnapshot', () => this.document.snapshotForSave())
    bridge.handle('document:getText', () => this.editor.document.toString())
    bridge.on('document:replaced', (document) => this.replaceDocument(document))
    bridge.on('editor:revealHeading', (anchor) => this.links.revealHeading(anchor))
    if (initial.revealHeading) this.links.revealHeading(initial.revealHeading)
  }

  /**
   * The window now shows another file (Open Recent File): a fresh editor, as if
   * the window had just opened it. Settings, styles and components for it came
   * just before, through their own events; the preview is updated by main.
   */
  private replaceDocument(document: DocumentContent): void {
    this.editor.replaceDocument(document.content)
    this.editorOptions.refresh()
    this.language.reset(document.filePath)
    this.foldFrontMatterIfWanted()
    this.editorStatus.reset(this.editor.state)
    this.sectionTrail.reset(this.editor.state)
    this.document.reset(document)
    this.environment.reset()
    this.previewSync.documentReplaced()
  }

  private foldFrontMatterIfWanted(): void {
    if (!this.language.isMarkdown || !this.settings.current['editor.foldFrontMatter']) return
    const fold = foldFrontMatter(this.editor.state)
    if (fold) this.editor.apply(fold)
  }

  /** Facts available to keybinding `when` clauses. */
  private registerContextKeys(): void {
    const keys = this.contextKeys
    keys.register('editorLangId', () => this.language.id)
    keys.register('editorTextFocus', () => this.editor.hasFocus)
    keys.register('editorHasSelection', () => !this.editor.state.selection.main.empty)
    keys.register(
      'editorHasMultipleSelections',
      () => this.editor.state.selection.ranges.length > 1
    )
  }

  private registerCommands(contributions: readonly CommandContribution[]): void {
    for (const contribution of contributions) contribution.register(this.commands)
  }
}
