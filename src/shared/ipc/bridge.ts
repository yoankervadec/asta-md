import type { Disposable } from '../events/Emitter'
import type { ArgsOf, MainApi, RendererApi, RendererEvents, ResultOf } from './contract'

/**
 * What the preload script exposes to the renderer as `window.asta`.
 * The renderer never touches `ipcRenderer` directly; everything goes through this
 * typed surface.
 */
export interface AstaBridge {
  /** Ask the main process something and wait for the answer. */
  invoke<K extends keyof MainApi>(
    channel: K,
    ...args: ArgsOf<MainApi, K>
  ): Promise<ResultOf<MainApi, K>>

  /** Listen to a notification from the main process. */
  on<K extends keyof RendererEvents>(channel: K, listener: RendererEvents[K]): Disposable

  /** Answer requests the main process sends to this window. One handler per channel. */
  handle<K extends keyof RendererApi>(
    channel: K,
    handler: (
      ...args: ArgsOf<RendererApi, K>
    ) => ResultOf<RendererApi, K> | Promise<ResultOf<RendererApi, K>>
  ): Disposable
}
