import type { CommandId } from '../commands/commands'
import type { ComponentLanguage, ComponentSource } from '../components/ComponentDefinition'
import type { OperatingSystem } from '../keybindings/KeySequence'
import type { Settings } from '../settings/schema'

/**
 * The single definition of every message exchanged between the main process and a
 * window's renderer. Both sides are typed from these interfaces, so renaming a
 * channel or changing a payload is a compile error everywhere it is used.
 *
 * Three directions, three interfaces:
 *   MainApi         renderer asks main, waits for an answer   (ipcRenderer.invoke)
 *   RendererApi     main asks renderer, waits for an answer   (custom RPC, see RendererConnection)
 *   RendererEvents  main notifies renderer, no answer         (webContents.send)
 *
 * To add a message: add a line to the right interface, then implement it on the
 * receiving side (`IpcRouter.handle` in main, `bridge.handle` / `bridge.on` in the renderer).
 */

// ---------------------------------------------------------------------------
// Payloads

/** The text of a document at a given moment, tagged so saves can be matched to it. */
export interface DocumentSnapshot {
  readonly content: string
  /** Increases on every edit; lets the renderer know exactly which text was saved. */
  readonly revision: number
}

export interface DocumentInfo {
  readonly filePath: string | null
  /** File name, or "Untitled" / "Untitled 2" for a new document. */
  readonly displayName: string
}

export interface WindowState {
  readonly alwaysOnTop: boolean
}

/**
 * User stylesheets, by id, in the order they apply. Content is raw CSS.
 * ("preview" joins in the preview phase.)
 */
export interface UserStyleSheets {
  /** editor.css next to settings.json. */
  readonly editor: string
  /** The document's environment's editor.css; empty without an environment. */
  readonly environment: string
}

export type UserStyleSheetId = keyof UserStyleSheets

/** The document's environment, and where its name came from. */
export interface EnvironmentInfo {
  /** null when the document has no environment. */
  readonly name: string | null
  /** `env:` in the front matter, or the nearest `.asta.json`. */
  readonly source: 'document' | 'folder' | null
  /** False when the name has no environment folder (a typo, or not created yet). */
  readonly exists: boolean
  /** The folder default, even when the front matter overrides it. */
  readonly folderDefault: string | null
}

export interface InitialWindowState {
  readonly os: OperatingSystem
  readonly document: DocumentInfo & { readonly content: string }
  readonly window: WindowState
  /** Effective settings: global, then the environment's. */
  readonly settings: Settings
  readonly styles: UserStyleSheets
  readonly environment: EnvironmentInfo
  /** Effective component files: global, with the environment's replacing them by name. */
  readonly components: readonly ComponentSource[]
}

/** What "New Component..." asks main to create. */
export interface NewComponentRequest {
  readonly name: string
  readonly language: ComponentLanguage
  /** The global components folder, or the document's environment's. */
  readonly scope: 'global' | 'environment'
}

export interface SaveOptions {
  /** Always ask for a location, even if the document already has one. */
  readonly saveAs: boolean
}

export type SaveResult =
  | { readonly status: 'saved'; readonly filePath: string }
  | { readonly status: 'cancelled' }
  | { readonly status: 'failed'; readonly message: string }

export interface DocumentSavedEvent extends DocumentInfo {
  readonly revision: number
}

// ---------------------------------------------------------------------------
// Channels

/** Renderer -> main, with a response. */
export interface MainApi {
  'window:getInitialState': () => InitialWindowState
  'document:save': (snapshot: DocumentSnapshot, options: SaveOptions) => SaveResult
  'document:setDirty': (dirty: boolean) => void
  /** The `env:` value in the document's front matter changed (null: none). */
  'document:setEnvironment': (name: string | null) => void
  /** Names of the environments that exist, sorted. */
  'environment:list': () => string[]
  /** Creates an environment's folder and files (does nothing if it exists). */
  'environment:create': (name: string) => void
  /**
   * Sets (null: removes) the default environment of the document's folder, in
   * its `.asta.json`. The document must have been saved.
   */
  'environment:setFolderDefault': (name: string | null) => void
  /**
   * Opens the file of a component this document can use (its environment's, or
   * else the global one) in a window. False when there is no such component.
   */
  'components:open': (name: string) => boolean
  /**
   * Creates a component's file from a template and opens it. If the folder
   * already defines that component, opens its file instead.
   */
  'components:create': (request: NewComponentRequest) => void
  /** Run a command the renderer does not handle itself (New File, Open...). */
  'command:execute': (id: CommandId) => void
}

/** Main -> renderer, with a response. */
export interface RendererApi {
  'document:getSnapshot': () => DocumentSnapshot
  /** Run a renderer command (Save, Undo...), e.g. from a native menu click. */
  'command:execute': (id: CommandId) => void
}

/** Main -> renderer, fire and forget. */
export interface RendererEvents {
  'window:stateChanged': (state: WindowState) => void
  'document:saved': (event: DocumentSavedEvent) => void
  /** Effective settings changed: settings.json, or the environment's. */
  'settings:changed': (settings: Settings) => void
  'environment:changed': (environment: EnvironmentInfo) => void
  'styles:changed': (styles: UserStyleSheets) => void
  'components:changed': (components: readonly ComponentSource[]) => void
}

// ---------------------------------------------------------------------------
// Helpers to derive argument and result types from the maps above.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyFunction = (...args: any[]) => any

export type ArgsOf<M, K extends keyof M> = M[K] extends AnyFunction ? Parameters<M[K]> : never
export type ResultOf<M, K extends keyof M> = M[K] extends AnyFunction
  ? Awaited<ReturnType<M[K]>>
  : never

// ---------------------------------------------------------------------------
// Low-level RPC envelope for main -> renderer requests (Electron has no built-in
// equivalent of `invoke` in that direction).

export const RPC_REQUEST_CHANNEL = 'rpc:request'
export const RPC_RESPONSE_CHANNEL = 'rpc:response'

export interface RpcRequest {
  readonly id: number
  readonly channel: string
  readonly args: readonly unknown[]
}

export type RpcResponse =
  | { readonly id: number; readonly ok: true; readonly result: unknown }
  | { readonly id: number; readonly ok: false; readonly error: string }
