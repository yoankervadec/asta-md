import { Store } from '../base/Store'
import type { SettingsStore } from '../settings/SettingsStore'

export interface WorkbenchLayoutState {
  readonly statusBarVisible: boolean
}

/**
 * Which parts of the window are shown. A setting gives the default; a command
 * toggles it for this window only, until the setting itself changes (the same
 * rule as word wrap).
 */
export class WorkbenchLayout extends Store<WorkbenchLayoutState> {
  private lastSetting: boolean

  constructor(private readonly settings: SettingsStore) {
    const visible = settings.current['workbench.statusBar.visible']
    super({ statusBarVisible: visible })
    this.lastSetting = visible
    settings.subscribe(() => this.onSettingsChanged())
  }

  toggleStatusBar(): void {
    this.update({ statusBarVisible: !this.current.statusBarVisible })
  }

  private onSettingsChanged(): void {
    const visible = this.settings.current['workbench.statusBar.visible']
    if (visible === this.lastSetting) return
    this.lastSetting = visible
    this.update({ statusBarVisible: visible })
  }
}
