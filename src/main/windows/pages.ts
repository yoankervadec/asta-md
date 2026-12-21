import { net, shell, type BrowserWindow, type WebContents } from 'electron'
import { extname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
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

/** Font files, by extension, as a page's stylesheets load them. */
const FONT_TYPES = new Map([
  ['.woff2', 'font/woff2'],
  ['.woff', 'font/woff'],
  ['.ttf', 'font/ttf'],
  ['.otf', 'font/otf']
])

/**
 * A font of the pages' own stylesheets (KaTeX's), by its URL, as a data: URL,
 * to embed in an export; null for anything else: another file, a font from
 * outside the app's pages.
 */
export async function readPageFont(url: string): Promise<string | null> {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return null
  }
  const type = FONT_TYPES.get(extname(parsed.pathname).toLowerCase())
  // Normalized by URL ("..", "%2e%2e"), so a prefix check holds.
  if (!type || !parsed.href.startsWith(pagesBase())) return null
  try {
    const response = await net.fetch(parsed.href)
    if (!response.ok) return null
    return `data:${type};base64,${Buffer.from(await response.arrayBuffer()).toString('base64')}`
  } catch {
    return null
  }
}

/** Where the pages load from: the dev server, or the bundle's folder; ends with "/". */
function pagesBase(): string {
  const url = process.env['ELECTRON_RENDERER_URL']
  if (is.dev && url) return `${new URL(url).href.replace(/\/$/, '')}/`
  return `${pathToFileURL(join(__dirname, '../renderer')).href}/`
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
