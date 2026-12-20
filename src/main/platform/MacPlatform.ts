import type { BrowserWindow, BrowserWindowConstructorOptions } from 'electron'
import type { DocumentInfo } from '@shared/ipc/contract'
import { MacMenuBuilder } from '../menu/MacMenuBuilder'
import type { MenuBuilder, MenuBuilderDeps } from '../menu/MenuBuilder'
import { TITLE_BAR_HEIGHT, type Platform } from './Platform'

const TRAFFIC_LIGHT_SIZE = 12

export class MacPlatform implements Platform {
  readonly os = 'mac' as const
  readonly quitsWhenAllWindowsClosed = false

  windowChrome(): BrowserWindowConstructorOptions {
    return {
      // Hide the title bar but keep the traffic lights, vertically centred in ours.
      titleBarStyle: 'hidden',
      trafficLightPosition: { x: 14, y: (TITLE_BAR_HEIGHT - TRAFFIC_LIGHT_SIZE) / 2 }
    }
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
