import { contextBridge, ipcRenderer, webFrame, type IpcRendererEvent } from 'electron'
import type { AstaBridge } from '@shared/ipc/bridge'
import {
  RPC_REQUEST_CHANNEL,
  RPC_RESPONSE_CHANNEL,
  type RendererApi,
  type RpcRequest,
  type RpcResponse
} from '@shared/ipc/contract'

/**
 * Preload: the only code with access to both Electron IPC and the page.
 * It stays deliberately thin and generic; all channel typing comes from
 * shared/ipc/contract.ts, so new messages never require changes here, except
 * the few only the preload can answer (below).
 */

type RpcHandler = (...args: unknown[]) => unknown

const rpcHandlers = new Map<string, RpcHandler>()

/** Requests answered here rather than by the page: they need Electron's renderer APIs. */
const SPELLING_SUGGESTIONS: keyof RendererApi = 'spelling:suggestions'
rpcHandlers.set(SPELLING_SUGGESTIONS, (word) => webFrame.getWordSuggestions(String(word)))

ipcRenderer.on(RPC_REQUEST_CHANNEL, async (_event, request: RpcRequest) => {
  const handler = rpcHandlers.get(request.channel)
  let response: RpcResponse
  if (!handler) {
    response = { id: request.id, ok: false, error: `No renderer handler for "${request.channel}"` }
  } else {
    try {
      response = { id: request.id, ok: true, result: await handler(...request.args) }
    } catch (error) {
      response = { id: request.id, ok: false, error: String(error) }
    }
  }
  ipcRenderer.send(RPC_RESPONSE_CHANNEL, response)
})

const bridge = {
  invoke: (channel: string, ...args: unknown[]) => ipcRenderer.invoke(channel, ...args),

  on: (channel: string, listener: (...args: unknown[]) => void) => {
    const wrapped = (_event: IpcRendererEvent, ...args: unknown[]): void => listener(...args)
    ipcRenderer.on(channel, wrapped)
    return () => {
      ipcRenderer.removeListener(channel, wrapped)
    }
  },

  handle: (channel: string, handler: RpcHandler) => {
    if (rpcHandlers.has(channel)) throw new Error(`Renderer handler already set for "${channel}"`)
    rpcHandlers.set(channel, handler)
    return () => {
      rpcHandlers.delete(channel)
    }
  }
} as unknown as AstaBridge

contextBridge.exposeInMainWorld('asta', bridge)
