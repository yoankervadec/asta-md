import { is } from '@electron-toolkit/utils'
import type { BrowserWindow } from 'electron'

/**
 * In a release, Cmd+R (Ctrl+R) does not reload the page and Opt+Cmd+I
 * (Ctrl+Shift+I) does not open the developer tools: a user pressing them by
 * mistake would lose the page or land in a debugger. "Toggle Developer Tools"
 * stays in the View menu. In development, nothing is blocked.
 *
 * Takes the place of @electron-toolkit's `optimizer.watchWindowShortcuts`,
 * which in development also toggles the developer tools on F12, a key Asta
 * uses (Go to Component), without consuming it.
 */
export function blockDeveloperKeys(window: BrowserWindow): void {
  if (is.dev) return
  window.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return
    const reload = input.code === 'KeyR' && (input.control || input.meta)
    const devTools =
      input.code === 'KeyI' && ((input.alt && input.meta) || (input.control && input.shift))
    if (reload || devTools) event.preventDefault()
  })
}
