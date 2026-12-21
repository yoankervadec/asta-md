import type { WebContents } from 'electron'
import {
  RPC_REQUEST_CHANNEL,
  type ArgsOf,
  type RendererApi,
  type RendererEvents,
  type ResultOf,
  type RpcRequest,
  type RpcResponse
} from '@shared/ipc/contract'

interface PendingRequest {
  resolve: (value: unknown) => void
  reject: (error: Error) => void
  timer: NodeJS.Timeout
}

const DEFAULT_TIMEOUT_MS = 10_000

/**
 * The main process's typed line to one window's page: send it events, or ask it
 * something and await the answer (the reverse of `ipcRenderer.invoke`). Typed by
 * the contract that page speaks: the editor's by default, or the preview's.
 */
export class RendererConnection<Events = RendererEvents, Requests = RendererApi> {
  private nextRequestId = 1
  private readonly pending = new Map<number, PendingRequest>()

  constructor(private readonly webContents: WebContents) {}

  /** Fire-and-forget notification. */
  emit<K extends keyof Events & string>(channel: K, ...args: ArgsOf<Events, K>): void {
    if (!this.webContents.isDestroyed()) this.webContents.send(channel, ...args)
  }

  /** Ask the renderer and wait for its answer. */
  request<K extends keyof Requests & string>(
    channel: K,
    ...args: ArgsOf<Requests, K>
  ): Promise<ResultOf<Requests, K>> {
    return this.requestWithin(DEFAULT_TIMEOUT_MS, channel, ...args)
  }

  /** Like `request`, giving up after `timeoutMs` rather than the usual wait. */
  requestWithin<K extends keyof Requests & string>(
    timeoutMs: number,
    channel: K,
    ...args: ArgsOf<Requests, K>
  ): Promise<ResultOf<Requests, K>> {
    if (this.webContents.isDestroyed()) {
      return Promise.reject(new Error(`Renderer is gone (request "${channel}")`))
    }
    const id = this.nextRequestId++
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error(`Renderer did not answer "${channel}" in time`))
      }, timeoutMs)
      this.pending.set(id, { resolve: resolve as (v: unknown) => void, reject, timer })
      const request: RpcRequest = { id, channel, args }
      this.webContents.send(RPC_REQUEST_CHANNEL, request)
    })
  }

  /** Called by the IpcRouter when this renderer answers a request. */
  settle(response: RpcResponse): void {
    const pending = this.pending.get(response.id)
    if (!pending) return
    this.pending.delete(response.id)
    clearTimeout(pending.timer)
    if (response.ok) pending.resolve(response.result)
    else pending.reject(new Error(response.error))
  }

  dispose(): void {
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer)
      pending.reject(new Error('Window closed'))
    }
    this.pending.clear()
  }
}
