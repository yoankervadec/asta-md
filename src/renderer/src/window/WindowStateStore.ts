import type { AstaBridge } from '@shared/ipc/bridge'
import type { WindowState } from '@shared/ipc/contract'
import { Store } from '../base/Store'

/**
 * Mirror of the window's state, owned by the main process (DocumentWindow).
 * To change it, run a command; the main process applies it and notifies us.
 */
export class WindowStateStore extends Store<WindowState> {
  constructor(bridge: AstaBridge, initial: WindowState) {
    super(initial)
    bridge.on('window:stateChanged', (state) => this.update(state))
  }
}
