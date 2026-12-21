import { is } from '@electron-toolkit/utils'
import type { BrowserWindow } from 'electron'

/**
 * In a release, Cmd+R (Ctrl+R) does not reload the page: a user pressing it by
 * mistake would lose the page. In development, nothing is blocked.
 *
 * Opt+Cmd+I (Ctrl+Shift+I) is left alone: it is the Toggle Developer Tools
 * keybinding, and blocking the key here would also stop the menu's shortcut.
 *
 * Takes the place of @electron-toolkit's `optimizer.watchWindowShortcuts`,
 * which in development also toggles the developer tools on F12, a key Asta
 * uses (Go to Component), without consuming it.
 */
export function blockDeveloperKeys(window: BrowserWindow): void {
  if (is.dev) return
  window.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return
    // Plain Cmd+R only: Opt+Cmd+R is Reveal in Finder.
    const reload = input.code === 'KeyR' && (input.control || input.meta) && !input.alt
    if (reload) event.preventDefault()
  })
}
