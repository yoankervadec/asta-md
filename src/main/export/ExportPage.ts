import { BrowserWindow } from 'electron'
import { join } from 'node:path'
import type { PreviewInitialState } from '@shared/ipc/contract'
import { keepPageInPlace, loadPage } from '../windows/pages'

/** An export taking longer than this has failed (a page that never answers). */
const TIMEOUT_MS = 30_000

/**
 * The preview page, in a hidden window, rendering one document once for
 * export: the same renderer, components and stylesheets as the preview window,
 * so an export looks like the preview. The page asks for its state, renders,
 * and sends back a standalone page (`preview:exported`); then the window closes.
 */
export class ExportPage {
  private readonly browserWindow: BrowserWindow
  private settle!: { resolve: (html: string) => void; reject: (error: Error) => void }
  /** The standalone page; rejected if the page fails or takes too long. */
  readonly html: Promise<string>

  constructor(readonly initialState: PreviewInitialState) {
    this.html = new Promise((resolve, reject) => (this.settle = { resolve, reject }))
    this.browserWindow = new BrowserWindow({
      // About the preview's width: some documents lay out by the window's.
      width: 900,
      height: 800,
      show: false,
      webPreferences: {
        preload: join(__dirname, '../preload/index.js'),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        spellcheck: false
      }
    })
    const timer = setTimeout(
      () => this.settle.reject(new Error('The page took too long to render.')),
      TIMEOUT_MS
    )
    this.browserWindow.webContents.on('render-process-gone', () =>
      this.settle.reject(new Error('The page stopped while rendering.'))
    )
    void this.html
      .catch(() => undefined)
      .finally(() => {
        clearTimeout(timer)
        // After the page's last message is answered.
        setTimeout(() => this.browserWindow.destroy())
      })
    keepPageInPlace(this.browserWindow.webContents)
    loadPage(this.browserWindow, 'preview')
  }

  get webContents(): Electron.WebContents {
    return this.browserWindow.webContents
  }

  /** The page's answer. */
  finish(html: string): void {
    this.settle.resolve(html)
  }
}
