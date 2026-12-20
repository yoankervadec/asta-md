import type { BrowserWindow, BrowserWindowConstructorOptions, Rectangle } from 'electron'
import type { DocumentInfo } from '@shared/ipc/contract'
import type { OperatingSystem } from '@shared/keybindings/KeySequence'
import type { ContextMenuBuilder } from '../menu/ContextMenuBuilder'
import type { MenuBuilder, MenuBuilderDeps } from '../menu/MenuBuilder'

/**
 * Everything that differs between operating systems lives behind this interface.
 * The rest of the main process asks the platform instead of testing
 * `process.platform`, so porting to a new OS means writing one new class.
 */
export interface Platform {
  readonly os: OperatingSystem

  /** macOS apps stay alive with no window open; Windows apps quit. */
  readonly quitsWhenAllWindowsClosed: boolean

  /** Title bar and frame options for a document window. */
  windowChrome(): BrowserWindowConstructorOptions

  /** Show which file a window edits and whether it has unsaved changes. */
  representDocument(window: BrowserWindow, document: DocumentInfo, edited: boolean): void

  /**
   * Moves and resizes a window in one step, at once: never animated, as it
   * follows a key press. The window is out of full screen already.
   */
  moveWindow(window: BrowserWindow, bounds: Rectangle): void

  /** Keep a window above others (or stop doing so). */
  setFloating(window: BrowserWindow, floating: boolean, overFullScreen: boolean): void

  /**
   * The renderer's title bar is `height` pixels tall (it scales with the font
   * size): keep the native window buttons centred in it.
   */
  setTitleBarHeight(window: BrowserWindow, height: number): void

  createMenuBuilder(deps: MenuBuilderDeps): MenuBuilder

  /** The right-click menu, worded and arranged as the OS does it. */
  createContextMenuBuilder(): ContextMenuBuilder
}

/** Height of the custom title bar drawn by the renderer, in pixels. */
export const TITLE_BAR_HEIGHT = 36
