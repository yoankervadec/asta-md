import type { BrowserWindow } from 'electron'
import type { WindowPin } from './WindowPin'

/**
 * Any window of the app: a document window or a document's preview. Commands
 * that act on "the window" itself (Close Window, Always on Top, the window
 * presets, Reload Window, Developer Tools) work on this, whichever kind has focus.
 */
export interface AppWindow {
  readonly browserWindow: BrowserWindow
  /** Kept above other windows or not, on its own. */
  readonly pin: WindowPin
  focus(): void
  close(): void
  /** Loads the page again, keeping what it shows. */
  reload(): void | Promise<void>
}
