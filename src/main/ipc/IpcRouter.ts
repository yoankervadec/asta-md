import { ipcMain, type WebContents } from 'electron'
import {
  RPC_RESPONSE_CHANNEL,
  type ArgsOf,
  type MainApi,
  type PreviewApi,
  type ResultOf,
  type RpcResponse
} from '@shared/ipc/contract'
import type { DocumentWindow } from '../windows/DocumentWindow'
import type { PreviewWindow } from '../windows/PreviewWindow'

export type MainHandler<K extends keyof MainApi> = (
  window: DocumentWindow,
  ...args: ArgsOf<MainApi, K>
) => ResultOf<MainApi, K> | Promise<ResultOf<MainApi, K>>

export type PreviewHandler<K extends keyof PreviewApi> = (
  preview: PreviewWindow,
  ...args: ArgsOf<PreviewApi, K>
) => ResultOf<PreviewApi, K> | Promise<ResultOf<PreviewApi, K>>

export interface WindowLookup {
  fromWebContents(webContents: WebContents): DocumentWindow | undefined
  previewFromWebContents(webContents: WebContents): PreviewWindow | undefined
}

/**
 * Receives every message from renderers and hands it to the right handler,
 * together with the window that sent it: a DocumentWindow for the editor's
 * channels, a PreviewWindow for the preview's. A page can only use its own
 * contract's channels. Handlers never deal with raw Electron events.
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

  handlePreview<K extends keyof PreviewApi>(channel: K, handler: PreviewHandler<K>): void {
    ipcMain.handle(channel, (event, ...args) => {
      const preview = this.windows.previewFromWebContents(event.sender)
      if (!preview) throw new Error(`"${channel}" received from an unknown preview`)
      return handler(preview, ...(args as ArgsOf<PreviewApi, K>))
    })
  }
}
