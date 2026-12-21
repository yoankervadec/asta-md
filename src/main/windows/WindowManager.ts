import { BrowserWindow, dialog, type WebContents } from 'electron'
import { dirname, resolve } from 'node:path'
import { Emitter } from '@shared/events/Emitter'
import type { WindowLookup } from '../ipc/IpcRouter'
import type { AppStateStore } from '../state/AppStateStore'
import type { AppWindow } from './AppWindow'
import { DocumentWindow, MARKDOWN_FILTERS, type DocumentWindowDeps } from './DocumentWindow'
import type { PreviewWindow } from './PreviewWindow'
import type { Bounds } from './windowLayout'

export interface WindowManagerDeps extends DocumentWindowDeps {
  /** Remembers the Open dialog's last folder. */
  readonly state: AppStateStore
}

/** How to open a file: given for windows restored from the last session. */
export interface OpenFileOptions {
  readonly bounds?: Bounds
  readonly alwaysOnTop?: boolean
}

/** A window of the app, and the document it shows. */
export interface WindowTarget {
  /** The document window, or the document's preview. */
  readonly surface: AppWindow
  readonly document: DocumentWindow
}

/** Offset between a new window and the previous one, like macOS document apps. */
const CASCADE_OFFSET = 22

/**
 * Creates and tracks document windows. Guarantees one window per file: opening a
 * file that is already open focuses its window instead.
 */
export class WindowManager implements WindowLookup {
  private readonly windows = new Set<DocumentWindow>()
  private readonly byPath = new Map<string, DocumentWindow>()
  private untitledCount = 0

  private readonly didCreateWindow = new Emitter<DocumentWindow>()
  private readonly didCloseWindow = new Emitter<DocumentWindow>()
  readonly onDidCreateWindow = this.didCreateWindow.event
  readonly onDidCloseWindow = this.didCloseWindow.event

  constructor(private readonly deps: WindowManagerDeps) {}

  get count(): number {
    return this.windows.size
  }

  all(): readonly DocumentWindow[] {
    return [...this.windows]
  }

  /** The window showing this file, if one is open. */
  withPath(rawPath: string): DocumentWindow | undefined {
    return this.byPath.get(resolve(rawPath))
  }

  /** The document of the focused window, be it the document's window or its preview. */
  focused(): DocumentWindow | undefined {
    return this.focusedTarget()?.document
  }

  /** The focused window of ours, and its document. */
  focusedTarget(): WindowTarget | undefined {
    const focused = BrowserWindow.getFocusedWindow()
    return focused ? this.targetOf(focused) : undefined
  }

  fromBrowserWindow(browserWindow: BrowserWindow): DocumentWindow | undefined {
    return this.all().find((w) => w.browserWindow === browserWindow)
  }

  fromWebContents(webContents: WebContents): DocumentWindow | undefined {
    return this.all().find((w) => w.browserWindow.webContents === webContents)
  }

  previewFromWebContents(webContents: WebContents): PreviewWindow | undefined {
    return this.all().find((w) => w.preview?.browserWindow.webContents === webContents)?.preview
  }

  /** Which window of which document this is; undefined for a window that is not ours. */
  targetOf(browserWindow: BrowserWindow): WindowTarget | undefined {
    for (const document of this.windows) {
      if (document.browserWindow === browserWindow) return { surface: document, document }
      const preview = document.preview
      if (preview?.browserWindow === browserWindow) return { surface: preview, document }
    }
    return undefined
  }

  createUntitled(): DocumentWindow {
    this.untitledCount += 1
    const untitledName = this.untitledCount === 1 ? 'Untitled' : `Untitled ${this.untitledCount}`
    return this.create({ filePath: null, content: '', untitledName })
  }

  /**
   * Shows the Open dialog, then opens every file picked. It starts in the folder
   * of the document in front, else where the last file was picked.
   */
  async showOpenDialog(): Promise<void> {
    const current = this.focused()?.path
    const defaultPath = current ? dirname(current) : this.deps.state.current.lastOpenFolder
    const result = await dialog.showOpenDialog({
      properties: ['openFile', 'multiSelections'],
      filters: MARKDOWN_FILTERS,
      defaultPath: defaultPath ?? undefined
    })
    if (result.canceled || result.filePaths.length === 0) return
    this.deps.state.update({ lastOpenFolder: dirname(result.filePaths[0]) })
    for (const path of result.filePaths) await this.openFile(path)
  }

  async openFile(
    rawPath: string,
    options: OpenFileOptions = {}
  ): Promise<DocumentWindow | undefined> {
    const filePath = resolve(rawPath)
    const existing = this.byPath.get(filePath)
    if (existing) {
      existing.focus()
      return existing
    }

    const content = await this.read(filePath)
    if (content === undefined) return undefined

    // Like TextEdit: an empty, never-saved window in front is replaced by the file.
    const replaced = this.focused()
    const reuse = replaced?.isPristine ? replaced : undefined
    const { bounds, alwaysOnTop } = options
    const position = bounds ? { x: bounds.x, y: bounds.y } : reuse && this.positionOf(reuse)
    const size = bounds && { width: bounds.width, height: bounds.height }

    const window = this.create({
      filePath,
      content,
      untitledName: 'Untitled',
      position,
      size,
      alwaysOnTop
    })
    this.deps.recentFiles.add(filePath)
    reuse?.close()
    return window
  }

  /**
   * Shows a file in `window`, in place of its document, so moving between files
   * does not pile up windows. One window per file still holds: a file open in
   * another window brings that window to the front instead.
   */
  async openInWindow(window: DocumentWindow, rawPath: string): Promise<void> {
    const filePath = resolve(rawPath)
    if (window.path && resolve(window.path) === filePath) return window.focus()
    const existing = this.byPath.get(filePath)
    if (existing) return existing.focus()

    const content = await this.read(filePath)
    if (content === undefined) return
    if (await window.replaceDocument(filePath, content)) this.deps.recentFiles.add(filePath)
  }

  private create(options: ConstructorParameters<typeof DocumentWindow>[0]): DocumentWindow {
    const window = new DocumentWindow(
      { ...options, position: options.position ?? this.nextPosition() },
      this.deps
    )
    this.windows.add(window)
    if (options.filePath) this.byPath.set(resolve(options.filePath), window)

    window.onDidChangePath(({ oldPath, newPath }) => {
      if (oldPath) this.byPath.delete(resolve(oldPath))
      // "Save As" over a file open in another window: that window now shows stale
      // content. Phase 1 keeps the newest window as the owner of the path.
      this.byPath.set(resolve(newPath), window)
    })
    window.onDidRequestOpen((path) => void this.openFile(path))
    window.onDidClose(() => {
      this.windows.delete(window)
      if (window.path && this.byPath.get(resolve(window.path)) === window) {
        this.byPath.delete(resolve(window.path))
      }
      this.didCloseWindow.fire(window)
    })

    this.didCreateWindow.fire(window)
    return window
  }

  /** A file's text; undefined, after telling the user, if it cannot be read. */
  private async read(filePath: string): Promise<string | undefined> {
    try {
      return await this.deps.files.read(filePath)
    } catch (error) {
      dialog.showErrorBox(
        'The document could not be opened.',
        `${filePath}\n\n${error instanceof Error ? error.message : String(error)}`
      )
      // Gone or unreadable: no use offering it again.
      this.deps.recentFiles.remove(filePath)
      return undefined
    }
  }

  private positionOf(window: DocumentWindow): { x: number; y: number } {
    const [x, y] = window.browserWindow.getPosition()
    return { x, y }
  }

  /** Cascade from the focused window; let the OS centre the very first one. */
  private nextPosition(): { x: number; y: number } | undefined {
    const anchor = this.focused()
    if (!anchor) return undefined
    const { x, y } = this.positionOf(anchor)
    return { x: x + CASCADE_OFFSET, y: y + CASCADE_OFFSET }
  }
}
