import { screen, type BrowserWindow } from 'electron'
import type { Platform } from '../platform/Platform'
import { presetBounds, type Bounds, type WindowPreset } from './windowLayout'

/**
 * Moves windows where commands send them: a preset place on their screen, or
 * the document and its preview side by side. The geometry comes from
 * windowLayout (pure, tested); this class deals with the windows themselves:
 * out of full screen first, then moved by the platform, without animation.
 */
export class WindowArranger {
  constructor(private readonly platform: Platform) {}

  /** The usable part of the screen a window is on (no menu bar, no Dock). */
  workAreaOf(window: BrowserWindow): Bounds {
    return screen.getDisplayMatching(window.getBounds()).workArea
  }

  /** Sends a window to a preset place on its own screen. */
  async applyPreset(window: BrowserWindow, preset: WindowPreset): Promise<void> {
    await this.makeMovable(window)
    if (window.isDestroyed()) return
    this.platform.moveWindow(
      window,
      presetBounds(preset, window.getBounds(), this.workAreaOf(window))
    )
  }

  /** Puts a window at `bounds`, out of full screen first if needed. */
  async moveTo(window: BrowserWindow, bounds: Bounds): Promise<void> {
    await this.makeMovable(window)
    if (!window.isDestroyed()) this.platform.moveWindow(window, bounds)
  }

  /**
   * Brings a window back to a state where it can be moved: out of full screen
   * (once macOS's animation has ended, which cannot be skipped), and restored
   * if minimized. A maximized window is left to `Platform.moveWindow`.
   */
  private async makeMovable(window: BrowserWindow): Promise<void> {
    if (window.isFullScreen()) {
      await new Promise<void>((resolve) => {
        window.once('leave-full-screen', () => resolve())
        window.setFullScreen(false)
      })
    }
    if (window.isMinimized()) window.restore()
  }
}
