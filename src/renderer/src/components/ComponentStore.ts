import { ComponentSet } from '@shared/components/ComponentSet'
import type { ComponentSource } from '@shared/components/ComponentDefinition'
import type { AstaBridge } from '@shared/ipc/bridge'
import { Store } from '../base/Store'

export interface ComponentState {
  /** What this document can use: global components, with its environment's on top. */
  readonly components: ComponentSet
}

/**
 * The components this window's document can use. Main reads the files and layers
 * them; this store parses them (their problems were already reported by main).
 */
export class ComponentStore extends Store<ComponentState> {
  constructor(bridge: AstaBridge, initial: readonly ComponentSource[]) {
    super({ components: ComponentSet.fromSources(initial) })
    bridge.on('components:changed', (sources) =>
      this.update({ components: ComponentSet.fromSources(sources) })
    )
  }
}
