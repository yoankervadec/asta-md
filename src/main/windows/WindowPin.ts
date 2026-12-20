import type { BrowserWindow } from 'electron'
import { Emitter } from '@shared/events/Emitter'
import type { Settings } from '@shared/settings/schema'
import type { Platform } from '../platform/Platform'

/** Where a pin reads the settings that shape it: the window's environment. */
export interface PinSettingsSource {
  readonly settings: Settings
}

/**
 * Whether one window is pinned (kept above the others), and what that looks
 * like: floating, and the opacity of a pinned or an unpinned window, from the
 * settings. Each window of the app owns one, so a document and its preview are
 * pinned independently.
 */
export class WindowPin {
  private isPinned: boolean
  private readonly didChange = new Emitter<boolean>()
  /** Fired with the new state when the window is pinned or unpinned. */
  readonly onDidChange = this.didChange.event

  constructor(
    private readonly window: BrowserWindow,
    private readonly platform: Platform,
    private readonly source: PinSettingsSource,
    pinned = false
  ) {
    this.isPinned = pinned
    this.apply()
  }

  get pinned(): boolean {
    return this.isPinned
  }

  toggle(): void {
    this.set(!this.isPinned)
  }

  set(pinned: boolean): void {
    if (pinned === this.isPinned) return
    this.isPinned = pinned
    this.apply()
    this.didChange.fire(pinned)
  }

  /** Applies the state again, with the settings as they are now (after a change). */
  apply(): void {
    if (this.window.isDestroyed()) return
    const settings = this.source.settings
    this.platform.setFloating(this.window, this.isPinned, settings['window.pinnedOverFullScreen'])
    this.window.setOpacity(
      this.isPinned ? settings['window.pinnedOpacity'] : settings['window.opacity']
    )
  }

  dispose(): void {
    this.didChange.dispose()
  }
}
