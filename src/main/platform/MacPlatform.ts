import type { BrowserWindow, BrowserWindowConstructorOptions } from 'electron'
import type { DocumentInfo } from '@shared/ipc/contract'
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

  setFloating(window: BrowserWindow, floating: boolean, overFullScreen: boolean): void {
    // 'screen-saver' is the level needed to sit above full-screen apps.
    window.setAlwaysOnTop(floating, overFullScreen ? 'screen-saver' : 'floating')
    // Note: this call briefly hides the Dock icon while macOS switches the
    // process type; it only happens when toggling, so it is acceptable.
    window.setVisibleOnAllWorkspaces(floating && overFullScreen, { visibleOnFullScreen: true })
  }

  createMenuBuilder(deps: MenuBuilderDeps): MenuBuilder {
    return new MacMenuBuilder(deps)
  }
}
