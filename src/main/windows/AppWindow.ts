import type { BrowserWindow } from 'electron'

/**
 * Any window of the app: a document window or a document's preview. Commands
 * that act on "the window" itself (Close Window, Developer Tools) work on this,
 * whichever kind has focus.
 */
export interface AppWindow {
  readonly browserWindow: BrowserWindow
  focus(): void
  close(): void
}
