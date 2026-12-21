import { BrowserWindow, nativeTheme, screen } from 'electron'
import { join } from 'node:path'
import { Emitter, type Disposable } from '@shared/events/Emitter'
import type { SourceScrollPosition } from '@shared/preview/ScrollMap'
import { uiScale } from '@shared/settings/fontSize'
import type { Settings } from '@shared/settings/schema'
import type {
  DocumentInfo,
  PreviewAppearance,
  PreviewEvents,
  PreviewInitialState,
  PreviewRequests,
  SourceTarget,
  TaskToggle
} from '@shared/ipc/contract'
import type { WindowEnvironment } from '../environments/WindowEnvironment'
import { RendererConnection } from '../ipc/RendererConnection'
import { TITLE_BAR_HEIGHT, type Platform } from '../platform/Platform'
import type { AppWindow } from './AppWindow'
import { keepPageInPlace, loadPage } from './pages'
import { WindowPin } from './WindowPin'
import { previewBounds, type Bounds } from './windowLayout'

export interface PreviewWindowOptions {
  readonly document: DocumentInfo
  readonly text: string
  /** The document window it belongs to: the preview opens beside it. */
  readonly besides: BrowserWindow
  /** Where it opens instead, when given. */
  readonly bounds?: Bounds
}

/**
 * The rendered view of one document, in a window of its own. It is owned by its
 * DocumentWindow, which sends it the text as the user types and closes it along
 * with the document.
 *
 * Rendering happens in the preview's page, not here: this class only holds what
 * the page needs (text, scroll position, stylesheets, components) and passes
 * changes on. What it holds is for a page still loading, which missed them.
 */
export class PreviewWindow implements AppWindow {
  readonly browserWindow: BrowserWindow
  /** Pinned on its own, whether its document is pinned or not. Starts unpinned. */
  readonly pin: WindowPin
  private readonly page: RendererConnection<PreviewEvents, PreviewRequests>

  private document: DocumentInfo
  private text: string
  /** Where the editor is scrolled to, for the preview to follow; null: not followed. */
  private scroll: SourceScrollPosition | null = null
  /** The editor's cursor line, for the preview to mark; null: nothing marked. */
  private cursor: number | null = null
  private readonly subscriptions: Disposable[] = []
  private readonly didClose = new Emitter<void>()
  readonly onDidClose = this.didClose.event
  private readonly didScroll = new Emitter<SourceScrollPosition>()
  /** The user scrolled the preview: where it now is, for its document to follow. */
  readonly onDidScroll = this.didScroll.event
  private readonly didRequestReveal = new Emitter<SourceTarget>()
  /** The user double-clicked the preview: that place, to show in the editor. */
  readonly onDidRequestReveal = this.didRequestReveal.event
  private readonly didRequestTask = new Emitter<TaskToggle>()
  /** The user clicked a task's checkbox: the box to change in the text. */
  readonly onDidRequestTask = this.didRequestTask.event

  constructor(
    options: PreviewWindowOptions,
    private readonly deps: { readonly platform: Platform; readonly environment: WindowEnvironment }
  ) {
    this.document = options.document
    this.text = options.text

    const besides = options.besides.getBounds()
    this.browserWindow = new BrowserWindow({
      ...(options.bounds ?? previewBounds(besides, screen.getDisplayMatching(besides).workArea)),
      minWidth: 320,
      minHeight: 200,
      show: false,
      // Same as --background in workbench.css, so the window never flashes.
      backgroundColor: nativeTheme.shouldUseDarkColors ? '#1e1e1e' : '#fcfcfb',
      ...deps.platform.windowChrome(),
      webPreferences: {
        preload: join(__dirname, '../preload/index.js'),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        spellcheck: false
      }
    })
    this.page = new RendererConnection(this.browserWindow.webContents)
    this.updateTitle()

    const environment = deps.environment
    this.pin = new WindowPin(this.browserWindow, deps.platform, environment)
    this.pin.onDidChange((pinned) => this.page.emit('preview:pinned', pinned))
    this.subscriptions.push(
      environment.onDidChange(() => {
        this.pin.apply()
        this.page.emit('preview:styles', environment.previewStyles)
        this.page.emit('preview:components', environment.components)
        this.page.emit('preview:environment', environment.name)
        this.page.emit('preview:math', environment.settings['markdown.math.enabled'])
        this.page.emit('preview:appearance', previewAppearance(environment.settings))
        this.applyTitleBarHeight()
      })
    )
    this.applyTitleBarHeight()
    this.wireWindowEvents()
    loadPage(this.browserWindow, 'preview')
  }

  get initialState(): PreviewInitialState {
    const environment = this.deps.environment
    return {
      os: this.deps.platform.os,
      document: this.document,
      text: this.text,
      scroll: this.scroll,
      cursor: this.cursor,
      styles: environment.previewStyles,
      components: environment.components,
      environment: environment.name,
      pinned: this.pin.pinned,
      math: environment.settings['markdown.math.enabled'],
      appearance: previewAppearance(environment.settings),
      export: null
    }
  }

  /** As the editor's: taller with a bigger font, the window buttons centred in it. */
  private applyTitleBarHeight(): void {
    const scale = uiScale(this.deps.environment.settings['editor.fontSize'])
    this.deps.platform.setTitleBarHeight(this.browserWindow, Math.round(TITLE_BAR_HEIGHT * scale))
  }

  focus(): void {
    if (this.browserWindow.isMinimized()) this.browserWindow.restore()
    this.browserWindow.focus()
  }

  close(): void {
    this.browserWindow.close()
  }

  /** Main keeps everything the page shows: it comes back as it was. */
  reload(): void {
    this.browserWindow.webContents.reload()
  }

  /**
   * New text for the preview. `scroll` is where the editor stands in it, when
   * known; without it, the preview keeps its own place. `cursor`: the line to
   * mark in it; left out, the mark stays on the same line.
   */
  setText(
    text: string,
    scroll: SourceScrollPosition | null = null,
    cursor: number | null = this.cursor
  ): void {
    // Not stored when null: whether the preview follows changes only by setScroll.
    if (scroll && this.scroll) this.scroll = scroll
    if (text === this.text) return this.setCursor(cursor)
    this.text = text
    this.cursor = cursor
    this.page.emit('preview:text', text, scroll, cursor)
  }

  /** The editor's cursor moved to another line (null: mark nothing). */
  setCursor(line: number | null): void {
    if (line === this.cursor) return
    this.cursor = line
    this.page.emit('preview:cursor', line)
  }

  /** The user scrolled the preview page (reported by the page). */
  reportScroll(scroll: SourceScrollPosition): void {
    this.didScroll.fire(scroll)
  }

  /** The user double-clicked the preview page (reported by the page). */
  requestReveal(target: SourceTarget): void {
    this.didRequestReveal.fire(target)
  }

  /** The user clicked a task's checkbox in the preview page (reported by the page). */
  requestTask(toggle: TaskToggle): void {
    this.didRequestTask.fire(toggle)
  }

  /** The editor was scrolled: the preview follows (null: it stops following). */
  setScroll(scroll: SourceScrollPosition | null): void {
    this.scroll = scroll
    this.page.emit('preview:scroll', scroll)
  }

  /** The document was saved under another name. */
  setDocument(document: DocumentInfo): void {
    this.document = document
    this.updateTitle()
    this.page.emit('preview:document', document)
  }

  private updateTitle(): void {
    // Used by Mission Control and the Window menu; the page draws its own title bar.
    this.browserWindow.setTitle(`${this.document.displayName} (Preview)`)
  }

  private wireWindowEvents(): void {
    const win = this.browserWindow
    // Shown without taking focus: the user keeps typing in the document.
    win.once('ready-to-show', () => win.showInactive())
    win.on('closed', () => {
      this.page.dispose()
      for (const dispose of this.subscriptions) dispose()
      this.pin.dispose()
      this.didClose.fire()
      this.didClose.dispose()
      this.didScroll.dispose()
      this.didRequestReveal.dispose()
      this.didRequestTask.dispose()
    })
    keepPageInPlace(win.webContents)
  }
}

/** The settings the preview's chrome follows, as the editor's (AppearanceController). */
export function previewAppearance(settings: Settings): PreviewAppearance {
  return {
    accent: settings['workbench.accentColor'],
    uiScale: uiScale(settings['editor.fontSize'])
  }
}
