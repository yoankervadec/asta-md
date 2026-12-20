import { shell, type BrowserWindow, type WebContents } from 'electron'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { is } from '@electron-toolkit/utils'

/** The pages of the renderer bundle: one HTML entry point each (see electron.vite.config.ts). */
export type Page = 'index' | 'preview'

/**
 * Loads a page from the dev server in development, from the bundle otherwise.
 * The window's title stays the one its owner sets (the document's name, for the
 * Window menu and Mission Control), never the page's <title>.
 */
export function loadPage(window: BrowserWindow, page: Page): void {
  window.on('page-title-updated', (event) => event.preventDefault())
  const url = process.env['ELECTRON_RENDERER_URL']
  if (is.dev && url) void window.loadURL(`${url}/${page}.html`)
  else void window.loadFile(join(__dirname, `../renderer/${page}.html`))
}

/**
 * A page must never navigate away from itself. Web links open in the browser.
 * A file dropped on a window shows up as a navigation to file://...: it is handed
 * to `onFile` when given, and ignored otherwise.
 */
export function keepPageInPlace(contents: WebContents, onFile?: (path: string) => void): void {
  contents.setWindowOpenHandler(({ url }) => {
    if (isWebUrl(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  contents.on('will-navigate', (event, url) => {
    event.preventDefault()
    if (isWebUrl(url)) void shell.openExternal(url)
    else if (url.startsWith('file:')) onFile?.(fileURLToPath(url))
  })
}

function isWebUrl(url: string): boolean {
  return /^(https?|mailto):/i.test(url)
}
