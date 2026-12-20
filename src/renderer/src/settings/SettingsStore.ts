import type { AstaBridge } from '@shared/ipc/bridge'
import type { Settings } from '@shared/settings/schema'
import { Store } from '../base/Store'

/** Read-only mirror of the user's settings; the main process owns settings.json. */
export class SettingsStore extends Store<Settings> {
  constructor(bridge: AstaBridge, initial: Settings) {
    super(initial)
    bridge.on('settings:changed', (settings) => this.update(settings))
  }
}
