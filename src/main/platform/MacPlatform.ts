import type { BrowserWindow, BrowserWindowConstructorOptions, Rectangle } from 'electron'
import type { DocumentInfo } from '@shared/ipc/contract'
import type { ContextMenuBuilder } from '../menu/ContextMenuBuilder'
import { MacContextMenuBuilder } from '../menu/MacContextMenuBuilder'
import { MacMenuBuilder } from '../menu/MacMenuBuilder'
import type { MenuBuilder, MenuBuilderDeps } from '../menu/MenuBuilder'
import { TITLE_BAR_HEIGHT, type Platform } from './Platform'

const TRAFFIC_LIGHT_SIZE = 12

/** The traffic lights' top-left corner, vertically centred in our title bar. */
function trafficLightPosition(titleBarHeight: number): { x: number; y: number } {
  return { x: 14, y: Math.round((titleBarHeight - TRAFFIC_LIGHT_SIZE) / 2) }
}

export class MacPlatform implements Platform {
  readonly os = 'mac' as const
  readonly quitsWhenAllWindowsClosed = false

  windowChrome(): BrowserWindowConstructorOptions {
    return {
      // Hide the title bar but keep the traffic lights, vertically centred in ours.
      titleBarStyle: 'hidden',
      trafficLightPosition: trafficLightPosition(TITLE_BAR_HEIGHT)
    }
  }

  setTitleBarHeight(window: BrowserWindow, height: number): void {
    window.setWindowButtonPosition(trafficLightPosition(height))
  }

  representDocument(window: BrowserWindow, document: DocumentInfo, edited: boolean): void {
    // Used by Mission Control, the Window menu and the Dock menu.
    window.setTitle(document.displayName)
    window.setRepresentedFilename(document.filePath ?? '')
    // Draws the dot in the red close button.
    window.setDocumentEdited(edited)
  }

  moveWindow(window: BrowserWindow, bounds: Rectangle): void {
    // A zoomed (maximized) window is simply given its new frame: unmaximize()
    // first would play macOS's zoom animation before the move.
    window.setBounds(bounds, false)
  }

  setFloating(window: BrowserWindow, floating: boolean, overFullScreen: boolean): void {
    // 'screen-saver' is the level needed to sit above full-screen apps.
    window.setAlwaysOnTop(floating, overFullScreen ? 'screen-saver' : 'floating')
    // Floating over full-screen apps needs Asta to be a Dock-less "UI element"
    // app, which also hides its menu bar: Electron switches the whole app to that
    // whenever visibleOnFullScreen is true, and back when it is false. So call it
    // only on a real change, with visibleOnFullScreen following the pin. (Called
    // with true on every window creation, it used to leave Asta with no menu bar.)
    const overAllSpaces = floating && overFullScreen
    if (window.isVisibleOnAllWorkspaces() !== overAllSpaces) {
      window.setVisibleOnAllWorkspaces(overAllSpaces, { visibleOnFullScreen: overAllSpaces })
    }
  }

  createMenuBuilder(deps: MenuBuilderDeps): MenuBuilder {
    return new MacMenuBuilder(deps)
  }

  createContextMenuBuilder(): ContextMenuBuilder {
    return new MacContextMenuBuilder()
  }
}
