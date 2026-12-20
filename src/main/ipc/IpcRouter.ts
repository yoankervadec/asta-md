import { ipcMain, type WebContents } from 'electron'
import {
  RPC_RESPONSE_CHANNEL,
  type ArgsOf,
  type MainApi,
  type ResultOf,
  type RpcResponse
} from '@shared/ipc/contract'
import type { DocumentWindow } from '../windows/DocumentWindow'

export type MainHandler<K extends keyof MainApi> = (
  window: DocumentWindow,
  ...args: ArgsOf<MainApi, K>
) => ResultOf<MainApi, K> | Promise<ResultOf<MainApi, K>>

export interface WindowLookup {
  fromWebContents(webContents: WebContents): DocumentWindow | undefined
}

/**
 * Receives every message from renderers and hands it to the right handler,
 * together with the DocumentWindow that sent it. Handlers never deal with raw
 * Electron events.
 */
export class IpcRouter {
  constructor(private readonly windows: WindowLookup) {
    ipcMain.on(RPC_RESPONSE_CHANNEL, (event, response: RpcResponse) => {
      this.windows.fromWebContents(event.sender)?.renderer.settle(response)
    })
  }

  handle<K extends keyof MainApi>(channel: K, handler: MainHandler<K>): void {
    ipcMain.handle(channel, (event, ...args) => {
      const window = this.windows.fromWebContents(event.sender)
      if (!window) throw new Error(`"${channel}" received from an unknown window`)
      return handler(window, ...(args as ArgsOf<MainApi, K>))
    })
  }
}
