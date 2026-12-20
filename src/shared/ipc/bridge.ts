import type { Disposable } from '../events/Emitter'
import type {
  ArgsOf,
  MainApi,
  PreviewApi,
  PreviewEvents,
  PreviewRequests,
  RendererApi,
  RendererEvents,
  ResultOf
} from './contract'

/**
 * What the preload script exposes to a page as `window.asta`, typed by the
 * contract that page speaks. Pages never touch `ipcRenderer` directly.
 *
 *   Api       what the page may ask main
 *   Events    what main tells the page
 *   Requests  what main may ask the page
 */
export interface Bridge<Api, Events, Requests> {
  /** Ask the main process something and wait for the answer. */
  invoke<K extends keyof Api>(channel: K, ...args: ArgsOf<Api, K>): Promise<ResultOf<Api, K>>

  /** Listen to a notification from the main process. */
  on<K extends keyof Events>(channel: K, listener: Events[K]): Disposable

  /** Answer requests the main process sends to this window. One handler per channel. */
  handle<K extends keyof Requests>(
    channel: K,
    handler: (
      ...args: ArgsOf<Requests, K>
    ) => ResultOf<Requests, K> | Promise<ResultOf<Requests, K>>
  ): Disposable
}

/** The editor window's bridge. */
export type AstaBridge = Bridge<MainApi, RendererEvents, RendererApi>

/** The preview window's bridge. */
export type PreviewBridge = Bridge<PreviewApi, PreviewEvents, PreviewRequests>
