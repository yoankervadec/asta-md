import { BrowserWindow, app, dialog, nativeTheme } from 'electron'
import { basename, join } from 'node:path'
import { is } from '@electron-toolkit/utils'
import { Emitter, type Disposable } from '@shared/events/Emitter'
import type {
  DocumentInfo,
  DocumentSnapshot,
  ImageFile,
  InitialWindowState,
  SaveResult,
  WindowState
} from '@shared/ipc/contract'
import { languageForPath, type LanguageId } from '@shared/languages/documentLanguage'
import { uiScale } from '@shared/settings/fontSize'
import type { Settings } from '@shared/settings/schema'
import { saveImage } from '../documents/saveImage'
import type { TextFileService } from '../documents/TextFileService'
import type { ComponentFolder } from '../components/ComponentFolder'
import type { EnvironmentService } from '../environments/EnvironmentService'
import { WindowEnvironment } from '../environments/WindowEnvironment'
import { RendererConnection } from '../ipc/RendererConnection'
import { TITLE_BAR_HEIGHT, type Platform } from '../platform/Platform'
import type { SettingsService } from '../settings/SettingsService'
import type { SavedWindow } from '../state/appState'
import type { RecentFiles } from '../state/RecentFiles'
import type { UserStyleService } from '../styles/UserStyleService'
import type { AppWindow } from './AppWindow'
import { keepPageInPlace, loadPage } from './pages'
import { PreviewWindow } from './PreviewWindow'
import type { WindowArranger } from './WindowArranger'
import { WindowPin } from './WindowPin'
import { sideBySideBounds, type Bounds } from './windowLayout'

/** How long Reload Window waits for the page's text before taking it as broken. */
const RELOAD_TEXT_TIMEOUT_MS = 2000

export const MARKDOWN_FILTERS: Electron.FileFilter[] = [
  { name: 'Markdown', extensions: ['md', 'markdown', 'mdown', 'mkd'] },
  { name: 'Text', extensions: ['txt'] },
  { name: 'All Files', extensions: ['*'] }
]

export interface DocumentWindowDeps {
  readonly platform: Platform
  readonly files: TextFileService
  readonly settings: SettingsService
  readonly styles: UserStyleService
  readonly environments: EnvironmentService
  readonly components: ComponentFolder
  /** Told about every file opened or saved. */
  readonly recentFiles: RecentFiles
  /** Places the document and its preview side by side. */
  readonly arranger: WindowArranger
}

export interface DocumentWindowOptions {
  readonly filePath: string | null
  readonly content: string
  /** Name used while the document has never been saved: "Untitled", "Untitled 2"... */
  readonly untitledName: string
  readonly position?: { x: number; y: number }
  /** Default: 760 x 640. */
  readonly size?: { width: number; height: number }
  /** Starts always on top (a window restored from the last session). */
  readonly alwaysOnTop?: boolean
}

/**
 * One window editing one document. Owns the BrowserWindow, knows the file path and
 * whether there are unsaved changes, and handles saving and the close prompt.
 * The text itself lives in the renderer; this class asks for it when needed.
 *
 * Also owns the document's preview window, when one is open, and closes it with
 * the document.
 */
export class DocumentWindow implements AppWindow {
  readonly browserWindow: BrowserWindow
  readonly renderer: RendererConnection
  /** The document's environment: decides this window's effective settings and styles. */
  readonly environment: WindowEnvironment
  /** Settled once the environment is known, before the renderer gets its state. */
  private readonly environmentReady: Promise<void>

  private readonly didChangePath = new Emitter<{ oldPath: string | null; newPath: string }>()
  /** Fired when the user asks to open a file dropped on the window. */
  private readonly didRequestOpen = new Emitter<string>()
  private readonly didClose = new Emitter<void>()
  /** Fired when the user picks Cancel in the "save changes?" prompt. */
  private readonly didCancelClose = new Emitter<void>()
  /** Fired when the user answered the prompt and the window is about to close. */
  private readonly didConfirmClose = new Emitter<void>()
  readonly onDidChangePath = this.didChangePath.event
  readonly onDidRequestOpen = this.didRequestOpen.event
  readonly onDidClose = this.didClose.event
  readonly onDidCancelClose = this.didCancelClose.event
  readonly onDidConfirmClose = this.didConfirmClose.event
  /** Fired with the window whose pin changed: this one, or its preview. */
  private readonly didChangePin = new Emitter<AppWindow>()
  readonly onDidChangePin = this.didChangePin.event
  /** Kept above other windows or not; the preview has a pin of its own. */
  readonly pin: WindowPin

  private filePath: string | null
  private readonly untitledName: string
  /** Text handed to the renderer once at startup, then released. */
  private initialContent: string
  private dirty = false
  private previewWindow: PreviewWindow | undefined
  /** The page has asked for its initial state: it can be sent events. */
  private pageReady = false
  /** A heading to show, asked for before the page was ready. */
  private pendingHeading: string | undefined
  private closeConfirmed = false
  private closePromptOpen = false
  private reloading = false
  private readonly subscriptions: Disposable[] = []

  constructor(
    options: DocumentWindowOptions,
    private readonly deps: DocumentWindowDeps
  ) {
    this.filePath = options.filePath
    this.initialContent = options.content
    this.untitledName = options.untitledName

    this.browserWindow = new BrowserWindow({
      width: 760,
      height: 640,
      minWidth: 320,
      minHeight: 200,
      ...options.position,
      ...options.size,
      show: false,
      // Same as --background in workbench.css, so the window never flashes.
      backgroundColor: nativeTheme.shouldUseDarkColors ? '#1e1e1e' : '#fcfcfb',
      ...deps.platform.windowChrome(),
      webPreferences: {
        preload: join(__dirname, '../preload/index.js'),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        spellcheck: true
      }
    })
    this.renderer = new RendererConnection(this.browserWindow.webContents)

    this.environment = new WindowEnvironment(deps, this.filePath, options.content)
    this.environmentReady = this.environment.refresh()
    this.pin = new WindowPin(
      this.browserWindow,
      deps.platform,
      this.environment,
      options.alwaysOnTop ?? false
    )
    this.pin.onDidChange(() => {
      this.publishWindowState()
      this.didChangePin.fire(this)
    })
    this.applySettings(this.environment.settings)
    this.subscriptions.push(
      this.environment.onDidChange(() => {
        const settings = this.environment.settings
        this.applySettings(settings)
        this.renderer.emit('settings:changed', settings)
        this.renderer.emit('styles:changed', this.environment.editorStyles)
        this.renderer.emit('environment:changed', this.environment.info)
        this.renderer.emit('components:changed', this.environment.components)
      })
    )
    this.updateRepresentation()
    this.wireWindowEvents()
    this.load()
  }

  // ---------------------------------------------------------------------------
  // Queries

  get path(): string | null {
    return this.filePath
  }

  get displayName(): string {
    return this.filePath ? basename(this.filePath) : this.untitledName
  }

  /** Markdown, JSON or CSS, from the file name. Only Markdown has a preview. */
  get language(): LanguageId {
    return languageForPath(this.filePath)
  }

  get isDirty(): boolean {
    return this.dirty
  }

  /** True for a never-saved window with nothing typed: it can be reused. */
  get isPristine(): boolean {
    return this.filePath === null && !this.dirty
  }

  get info(): DocumentInfo {
    return { filePath: this.filePath, displayName: this.displayName }
  }

  get windowState(): WindowState {
    return { alwaysOnTop: this.pin.pinned, previewOpen: this.previewWindow !== undefined }
  }

  /** The document's preview window, while it is open. */
  get preview(): PreviewWindow | undefined {
    return this.previewWindow
  }

  /**
   * What to reopen in the next session: the file, where the window is (its
   * size before full screen or maximizing) and whether it is pinned. Undefined
   * for a document never saved.
   */
  get sessionEntry(): SavedWindow | undefined {
    if (!this.filePath) return undefined
    return {
      path: this.filePath,
      bounds: this.browserWindow.getNormalBounds(),
      pinned: this.pin.pinned
    }
  }

  async getInitialState(): Promise<InitialWindowState> {
    await this.environmentReady
    const state: InitialWindowState = {
      os: this.deps.platform.os,
      document: { ...this.info, content: this.initialContent },
      window: this.windowState,
      settings: this.environment.settings,
      styles: this.environment.editorStyles,
      environment: this.environment.info,
      components: this.environment.components,
      revealHeading: this.pendingHeading ?? null,
      dirty: this.dirty,
      dataFolder: app.getPath('userData')
    }
    this.pendingHeading = undefined
    this.pageReady = true
    // Keep the content for a renderer reload during development only.
    if (!is.dev) this.initialContent = ''
    return state
  }

  // ---------------------------------------------------------------------------
  // Commands

  /**
   * Saves an image pasted or dropped into the document, in its image folder.
   * The path to link to, relative to the document; null when not saved: the
   * document has no file yet (the user is told), or writing failed (likewise).
   */
  async saveImage(image: ImageFile): Promise<string | null> {
    if (!this.filePath) {
      await dialog.showMessageBox(this.browserWindow, {
        type: 'info',
        message: 'Save the document first.',
        detail: 'Pasted and dropped images are saved in a folder next to the document.'
      })
      return null
    }
    try {
      const folder = this.environment.settings['markdown.images.folder']
      return await saveImage(this.filePath, folder, image)
    } catch (error) {
      await dialog.showMessageBox(this.browserWindow, {
        type: 'error',
        message: `The image "${image.name}" could not be saved.`,
        detail: error instanceof Error ? error.message : String(error)
      })
      return null
    }
  }

  /**
   * Shows a heading of the document, by its anchor. A page still loading gets
   * it with its initial state.
   */
  revealHeading(fragment: string): void {
    if (this.pageReady) this.renderer.emit('editor:revealHeading', fragment)
    else this.pendingHeading = fragment
  }

  focus(): void {
    if (this.browserWindow.isMinimized()) this.browserWindow.restore()
    this.browserWindow.focus()
  }

  /**
   * Brings the window to the front once it is shown. Windows show when their
   * page is ready, in no set order: this decides which one ends up in front.
   */
  focusWhenShown(): void {
    if (this.browserWindow.isVisible()) this.focus()
    else this.browserWindow.once('show', () => this.focus())
  }

  close(): void {
    this.browserWindow.close()
  }

  /**
   * Loads the page again, to get out of a state gone wrong. The text comes back
   * as it was, unsaved changes included (still unsaved); the undo history and
   * the cursor do not. A page that does not answer gets the file as on disk,
   * once the user agreed to lose the unsaved changes, if any.
   */
  async reload(): Promise<void> {
    if (this.reloading) return
    this.reloading = true
    try {
      const content = await this.textForReload()
      if (content === null || this.browserWindow.isDestroyed()) return
      this.initialContent = content
      this.pageReady = false
      this.browserWindow.webContents.reload()
    } finally {
      this.reloading = false
    }
  }

  setDirty(dirty: boolean): void {
    if (this.dirty === dirty) return
    this.dirty = dirty
    this.updateRepresentation()
  }

  /**
   * Opens the preview beside the document, with the text as it is now, or
   * brings it to the front when it is already open.
   * Only Markdown documents have one.
   */
  async showPreview(): Promise<void> {
    if (this.language !== 'markdown') return
    if (this.previewWindow) this.previewWindow.focus()
    else await this.openPreview()
  }

  /**
   * Opens the preview if needed, then gives the document the left half of its
   * screen and the preview the right half, both at full height. The document
   * keeps the focus, to go on typing. A preview opened here opens in its place,
   * rather than beside the document and then moved. Markdown documents only.
   */
  async showPreviewToSide(): Promise<void> {
    if (this.language !== 'markdown') return
    const arranger = this.deps.arranger
    const bounds = sideBySideBounds(arranger.workAreaOf(this.browserWindow))
    const preview = await this.openPreview(bounds.preview)
    if (!preview) return
    await Promise.all([
      arranger.moveTo(this.browserWindow, bounds.document),
      arranger.moveTo(preview.browserWindow, bounds.preview)
    ])
    if (this.browserWindow.isDestroyed() || preview.browserWindow.isDestroyed()) return
    preview.browserWindow.showInactive()
    this.focus()
  }

  /**
   * The preview, opened with the text as it is now if it was not open: at
   * `bounds` when given, else beside the document. Undefined if the document
   * closed meanwhile.
   */
  private async openPreview(bounds?: Bounds): Promise<PreviewWindow | undefined> {
    if (this.previewWindow) return this.previewWindow
    const text = await this.renderer.request('document:getText')
    // Opened or closed while waiting for the text.
    if (this.previewWindow || this.browserWindow.isDestroyed()) return this.previewWindow

    const preview = new PreviewWindow(
      { document: this.info, text, besides: this.browserWindow, bounds },
      { platform: this.deps.platform, environment: this.environment }
    )
    this.previewWindow = preview
    preview.pin.onDidChange(() => this.didChangePin.fire(preview))
    preview.onDidScroll((scroll) => this.renderer.emit('preview:scrolled', scroll))
    preview.onDidRequestReveal((target) => {
      if (!this.environment.settings['markdown.preview.doubleClickToSwitchToEditor']) return
      this.focus()
      this.renderer.emit('editor:reveal', target)
    })
    // The editor changes the text; the window keeps its focus where it is.
    preview.onDidRequestTask((toggle) => this.renderer.emit('editor:setTask', toggle))
    preview.onDidClose(() => {
      this.previewWindow = undefined
      this.publishWindowState()
    })
    // From now on, the renderer sends the text as the user types.
    this.publishWindowState()
    return preview
  }

  /**
   * Writes the snapshot to disk, asking for a location first when the document is
   * new or when `saveAs` is set. Tells the renderer which revision was saved.
   */
  async save(snapshot: DocumentSnapshot, saveAs: boolean): Promise<SaveResult> {
    let target = this.filePath
    if (saveAs || target === null) {
      const choice = await dialog.showSaveDialog(this.browserWindow, {
        defaultPath: target ?? join(app.getPath('documents'), `${this.displayName}.md`),
        filters: MARKDOWN_FILTERS
      })
      if (choice.canceled || !choice.filePath) return { status: 'cancelled' }
      target = choice.filePath
    }

    try {
      await this.deps.files.writeAtomic(target, snapshot.content)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      await dialog.showMessageBox(this.browserWindow, {
        type: 'error',
        message: `The document "${this.displayName}" could not be saved.`,
        detail: message
      })
      return { status: 'failed', message }
    }

    this.setPath(target)
    this.deps.recentFiles.add(target)
    this.renderer.emit('document:saved', { ...this.info, revision: snapshot.revision })
    return { status: 'saved', filePath: target }
  }

  /**
   * Shows another file in this window, in place of the document: the window
   * keeps its place, size and pin; the editor starts afresh (no undo history).
   * Unsaved changes are offered to be saved first. False if the user cancelled.
   */
  async replaceDocument(filePath: string, content: string): Promise<boolean> {
    if (this.dirty && !(await this.askToSaveChanges())) return false
    if (this.browserWindow.isDestroyed()) return false

    const oldPath = this.filePath
    this.filePath = filePath
    this.dirty = false
    // Kept for a renderer reload during development, as at creation.
    if (is.dev) this.initialContent = content
    this.updateRepresentation()
    // Settings, styles and components of the new document's environment reach
    // the renderer before the document itself.
    await this.environment.setDocument(filePath, content)
    this.renderer.emit('document:replaced', { ...this.info, content })
    this.previewWindow?.setDocument(this.info)
    this.previewWindow?.setText(content)
    this.closePreviewUnlessMarkdown()
    this.didChangePath.fire({ oldPath, newPath: filePath })
    return true
  }

  // ---------------------------------------------------------------------------
  // Internals

  /** The text the reloaded page starts with; null to not reload. */
  private async textForReload(): Promise<string | null> {
    try {
      return await this.renderer.requestWithin(RELOAD_TEXT_TIMEOUT_MS, 'document:getText')
    } catch {
      // The page is broken or stuck: its text is out of reach.
    }
    if (this.dirty && !(await this.confirmReloadLosingChanges())) return null
    try {
      const content = this.filePath ? await this.deps.files.read(this.filePath) : ''
      this.setDirty(false)
      return content
    } catch (error) {
      await dialog.showMessageBox(this.browserWindow, {
        type: 'error',
        message: `The window could not be reloaded: "${this.displayName}" could not be read.`,
        detail: error instanceof Error ? error.message : String(error)
      })
      return null
    }
  }

  private async confirmReloadLosingChanges(): Promise<boolean> {
    const RELOAD = 0
    const { response } = await dialog.showMessageBox(this.browserWindow, {
      type: 'warning',
      message: 'The window is not responding. Do you want to reload it anyway?',
      detail: `The changes you made to "${this.displayName}" will be lost.`,
      buttons: ['Reload', 'Cancel'],
      defaultId: 1,
      cancelId: 1
    })
    return response === RELOAD
  }

  private load(): void {
    loadPage(this.browserWindow, 'index')
  }

  private publishWindowState(): void {
    this.renderer.emit('window:stateChanged', this.windowState)
  }

  private setPath(newPath: string): void {
    const oldPath = this.filePath
    if (oldPath === newPath) return
    this.filePath = newPath
    this.updateRepresentation()
    this.previewWindow?.setDocument(this.info)
    this.closePreviewUnlessMarkdown()
    void this.environment.setFilePath(newPath)
    this.didChangePath.fire({ oldPath, newPath })
  }

  /** A document no longer in Markdown (Save As style.css) has nothing to preview. */
  private closePreviewUnlessMarkdown(): void {
    if (this.language !== 'markdown') this.previewWindow?.close()
  }

  private applySettings(settings: Settings): void {
    this.deps.platform.setTitleBarHeight(
      this.browserWindow,
      Math.round(TITLE_BAR_HEIGHT * uiScale(settings['editor.fontSize']))
    )
    this.pin.apply()
  }

  private updateRepresentation(): void {
    this.deps.platform.representDocument(this.browserWindow, this.info, this.dirty)
  }

  private wireWindowEvents(): void {
    const win = this.browserWindow

    win.once('ready-to-show', () => win.show())
    // .asta.json files or environment folders may have changed while away.
    win.on('focus', () => void this.environment.refresh())

    win.on('close', (event) => {
      if (this.closeConfirmed || !this.dirty) return
      event.preventDefault()
      void this.confirmClose()
    })

    win.on('closed', () => {
      this.previewWindow?.close()
      this.renderer.dispose()
      for (const dispose of this.subscriptions) dispose()
      this.environment.dispose()
      this.pin.dispose()
      this.didChangePin.dispose()
      this.didClose.fire()
    })

    // A file dropped on the window is opened in a window of its own.
    keepPageInPlace(win.webContents, (path) => this.didRequestOpen.fire(path))
  }

  /** Closing with unsaved changes: ask first, then close unless cancelled. */
  private async confirmClose(): Promise<void> {
    if (this.closePromptOpen) return
    try {
      if (!(await this.askToSaveChanges())) return this.didCancelClose.fire()
      this.closeConfirmed = true
      this.didConfirmClose.fire()
      this.browserWindow.close()
    } catch (error) {
      console.error('[window] close failed', error)
      this.didCancelClose.fire()
    }
  }

  /**
   * The macOS-style "Do you want to save the changes...?" sheet, before the
   * document goes away (closing, or another file in its place). True when it may
   * go: saved, or the user chose Don't Save. False on Cancel, a cancelled or
   * failed save, or while the sheet is already open.
   */
  private async askToSaveChanges(): Promise<boolean> {
    if (this.closePromptOpen) return false
    this.closePromptOpen = true
    try {
      const SAVE = 0
      const DONT_SAVE = 1
      const { response } = await dialog.showMessageBox(this.browserWindow, {
        type: 'warning',
        message: `Do you want to save the changes you made to "${this.displayName}"?`,
        detail: "Your changes will be lost if you don't save them.",
        buttons: ['Save', "Don't Save", 'Cancel'],
        defaultId: SAVE,
        cancelId: 2
      })
      if (response === DONT_SAVE) return true
      if (response !== SAVE) return false
      const snapshot = await this.renderer.request('document:getSnapshot')
      return (await this.save(snapshot, false)).status === 'saved'
    } finally {
      this.closePromptOpen = false
    }
  }
}
