import {
  nativeTheme,
  type BrowserWindow,
  type BrowserWindowConstructorOptions,
  type Rectangle
} from 'electron'
import type { DocumentInfo } from '@shared/ipc/contract'
import type { OperatingSystem } from '@shared/keybindings/KeySequence'
import type { ContextMenuBuilder } from '../menu/ContextMenuBuilder'
import type { MenuBuilder, MenuBuilderDeps } from '../menu/MenuBuilder'
import { WindowsContextMenuBuilder } from '../menu/WindowsContextMenuBuilder'
import { WindowsMenuBuilder } from '../menu/WindowsMenuBuilder'
import { TITLE_BAR_HEIGHT, type Platform } from './Platform'

/**
 * Windows (and, for now, Linux) behaviour. Not polished yet: the goal of this class
 * at this stage is to keep the door open, not to be a finished port.
 */
export class WindowsPlatform implements Platform {
  readonly quitsWhenAllWindowsClosed = true

  constructor(readonly os: OperatingSystem = 'windows') {}

  windowChrome(): BrowserWindowConstructorOptions {
    return {
      titleBarStyle: 'hidden',
      // Native minimise/maximise/close buttons drawn over our title bar.
      titleBarOverlay: {
        color: '#00000000',
        symbolColor: nativeTheme.shouldUseDarkColors ? '#ffffff' : '#000000',
        height: TITLE_BAR_HEIGHT
      },
      // The menu bar stays reachable with Alt but does not clutter the window.
      autoHideMenuBar: true
    }
  }

  representDocument(window: BrowserWindow, document: DocumentInfo, edited: boolean): void {
    // Shown in the taskbar. The window's own title bar is drawn by the renderer.
    window.setTitle(`${edited ? '* ' : ''}${document.displayName} - Asta`)
  }

  moveWindow(window: BrowserWindow, bounds: Rectangle): void {
    // A maximized window keeps its maximized size until it is restored.
    if (window.isMaximized()) window.unmaximize()
    window.setBounds(bounds, false)
  }

  setFloating(window: BrowserWindow, floating: boolean): void {
    window.setAlwaysOnTop(floating)
  }

  setTitleBarHeight(window: BrowserWindow, height: number): void {
    window.setTitleBarOverlay({ height })
  }

  createMenuBuilder(deps: MenuBuilderDeps): MenuBuilder {
    return new WindowsMenuBuilder(deps)
  }

  createContextMenuBuilder(): ContextMenuBuilder {
    return new WindowsContextMenuBuilder()
  }
}
