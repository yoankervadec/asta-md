import type { CommandId } from '../commands/commands'
import type { ComponentLanguage, ComponentSource } from '../components/ComponentDefinition'
import type { OperatingSystem } from '../keybindings/KeySequence'
import type { SourceScrollPosition } from '../preview/ScrollMap'
import type { Settings } from '../settings/schema'

/**
 * The single definition of every message exchanged between the main process and a
 * window's renderer. Both sides are typed from these interfaces, so renaming a
 * channel or changing a payload is a compile error everywhere it is used.
 *
 * Three directions, three interfaces, for the editor window:
 *   MainApi         renderer asks main, waits for an answer   (ipcRenderer.invoke)
 *   RendererApi     main asks renderer, waits for an answer   (custom RPC, see RendererConnection)
 *   RendererEvents  main notifies renderer, no answer         (webContents.send)
 *
 * The preview window is another page with its own, smaller contract: PreviewApi
 * and PreviewEvents (it answers no requests).
 *
 * To add a message: add a line to the right interface, then implement it on the
 * receiving side (`IpcRouter.handle` / `handlePreview` in main, `bridge.handle` /
 * `bridge.on` in the page). Channel names must be unique across all interfaces.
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

/** A document and its text: what a window shows. */
export interface DocumentContent extends DocumentInfo {
  readonly content: string
}

/** A file in the recent files list. */
export interface RecentFile {
  readonly path: string
  /** File name. */
  readonly name: string
  /** Its folder, for display: the home folder shortened to "~". */
  readonly folder: string
}

/** The document's text for its preview, and where the editor is scrolled to in that text. */
export interface PreviewText {
  readonly text: string
  /**
   * Null when unknown (the preview does not follow the editor, or the editor is
   * not shown): the preview keeps its place.
   */
  readonly scroll: SourceScrollPosition | null
  /** The cursor's line in the new text, for the preview to mark (null: mark nothing). */
  readonly cursor: number | null
}

/** An image pasted or dropped into a document, to save next to it. */
export interface ImageFile {
  /** Its file name ("image.png" for a screenshot). */
  readonly name: string
  /** Its MIME type ("image/png"). */
  readonly type: string
  readonly data: Uint8Array
}

/** A file a document can link to, for link suggestions. */
export interface LinkableFile {
  /** Relative to the document's folder, with "/" separators; not encoded. */
  readonly path: string
  readonly kind: 'markdown' | 'image' | 'other'
}

/** A heading of another Markdown file, for link suggestions ("file.md#anchor"). */
export interface LinkHeading {
  /** 1 to 6. */
  readonly level: number
  /** As a reader sees it, without its marks. */
  readonly text: string
  /** Its anchor, as the preview makes it. */
  readonly anchor: string
}

/** A place in the document's text, picked in its preview. */
export interface SourceTarget {
  /** 0-based document line. */
  readonly line: number
  /** A word picked there (the double-clicked one), to put the cursor on it. */
  readonly text?: string
  /** What comes just before the word on its line, to tell repeats of it apart. */
  readonly before?: string
}

/** A checkbox of a task list, clicked in the preview. */
export interface TaskToggle {
  /** 0-based document line of its item. */
  readonly line: number
  /** The state to give it: the opposite of what the preview showed. */
  readonly done: boolean
}

export interface WindowState {
  readonly alwaysOnTop: boolean
  /** The document's preview window is open. */
  readonly previewOpen: boolean
}

/**
 * The user stylesheets of one page, by id, in the order they apply. Content is
 * raw CSS. The editor gets editor.css files, the preview preview.css files.
 */
export interface UserStyleSheets {
  /** The file next to settings.json. */
  readonly global: string
  /** The document's environment's file; empty without an environment. */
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
  readonly document: DocumentContent
  readonly window: WindowState
  /** Effective settings: global, then the environment's. */
  readonly settings: Settings
  readonly styles: UserStyleSheets
  readonly environment: EnvironmentInfo
  /** Effective component files: global, with the environment's replacing them by name. */
  readonly components: readonly ComponentSource[]
  /** A heading to show once open (a link to "file.md#heading"), by its anchor; null: none. */
  readonly revealHeading: string | null
  /** The text differs from the file: the page was reloaded with unsaved changes. */
  readonly dirty: boolean
  /** The app's data folder, which holds settings.json and the environments. */
  readonly dataFolder: string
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
  /** The document's text, for its open preview (sent after a short pause in typing). */
  'preview:setText': (update: PreviewText) => void
  /**
   * The editor was scrolled: its open preview follows (null: stops following).
   * Sent at most once a frame while scrolling.
   */
  'preview:setScroll': (scroll: SourceScrollPosition | null) => void
  /**
   * The cursor moved to another line (0-based): its open preview marks the block
   * there. Null: mark nothing. Sent with the text instead while an update of it is
   * pending, so the line always refers to the text the preview shows.
   */
  'preview:setCursor': (line: number | null) => void
  /**
   * Recently opened or saved files that still exist, most recent first, without
   * this window's own document.
   */
  'recent:list': () => RecentFile[]
  /**
   * Shows a file in this window, in place of its document (after offering to
   * save changes). A file open in another window focuses that window instead.
   */
  'recent:open': (path: string) => void
  /**
   * Follow a link of the document (Cmd+click): a web page, or a file relative to
   * the document. Links to its own headings are followed by the editor itself.
   */
  'link:open': (href: string) => void
  /**
   * Files the document can link to, from its folder and below, nearest first
   * (hidden ones left out, the count capped). Empty for a document never saved.
   */
  'links:listFiles': () => LinkableFile[]
  /**
   * The headings of a Markdown file, by its path relative to the document (or
   * absolute), not encoded. Null when it is not a Markdown file or cannot be read.
   */
  'links:headings': (path: string) => LinkHeading[] | null
  /**
   * Save an image pasted or dropped into the document, in its image folder
   * (markdown.images.folder). Returns the path to link to, relative to the
   * document; null if it was not saved (the document has no file yet: the user
   * is told).
   */
  'image:save': (image: ImageFile) => string | null
  /**
   * An image the document shows from disk (an `asta-resource:` URL), as a data:
   * URL, to embed in rich text copied; null if it is not an image or cannot be read.
   */
  'clipboard:readImage': (url: string) => string | null
  /**
   * Rich text copied with its images from disk, read after the copy: replaces
   * the clipboard's content, as long as it still holds `text` (nothing else
   * was copied since).
   */
  'clipboard:addImages': (text: string, html: string) => void
  /** Run a command the renderer does not handle itself (New File, Open...). */
  'command:execute': (id: CommandId) => void
}

/** Main -> renderer, with a response. */
export interface RendererApi {
  'document:getSnapshot': () => DocumentSnapshot
  /** The current text, as is (unlike getSnapshot, no save participants run). */
  'document:getText': () => string
  /** Run a renderer command (Save, Undo...), e.g. from a native menu click. */
  'command:execute': (id: CommandId) => void
  /**
   * Spelling suggestions for a word, from the page's spell checker. Answered by the
   * preload (only it can reach webFrame), in every window, not by the page.
   */
  'spelling:suggestions': (word: string) => string[]
}

/** Main -> renderer, fire and forget. */
export interface RendererEvents {
  'window:stateChanged': (state: WindowState) => void
  'document:saved': (event: DocumentSavedEvent) => void
  /**
   * The window now shows another document (Open Recent File). Its environment's
   * settings, styles and components were sent just before.
   */
  'document:replaced': (document: DocumentContent) => void
  /** Effective settings changed: settings.json, or the environment's. */
  'settings:changed': (settings: Settings) => void
  'environment:changed': (environment: EnvironmentInfo) => void
  'styles:changed': (styles: UserStyleSheets) => void
  'components:changed': (components: readonly ComponentSource[]) => void
  /** The user scrolled the document's preview: where it now is, for the editor to follow. */
  'preview:scrolled': (scroll: SourceScrollPosition) => void
  /** A place picked in the preview (double-click): the editor puts the cursor there. */
  'editor:reveal': (target: SourceTarget) => void
  /** Show a heading, by its anchor (a link to "this-file.md#heading" was followed). */
  'editor:revealHeading': (fragment: string) => void
  /** A task's checkbox was clicked in the preview: the editor ticks or clears its box. */
  'editor:setTask': (toggle: TaskToggle) => void
}

// ---------------------------------------------------------------------------
// The preview window

/**
 * How a page rendered for export (Export as HTML, Export as PDF) is written: a
 * standalone HTML file, its local images embedded.
 */
export interface PageExportOptions {
  /**
   * 'auto': light and dark colours, as the reader's system prefers (HTML);
   * 'light': light only, for paper (PDF).
   */
  readonly colorScheme: 'auto' | 'light'
}

/** What the preview's chrome takes from the settings, as the editor's does. */
export interface PreviewAppearance {
  /** workbench.accentColor. */
  readonly accent: Settings['workbench.accentColor']
  /** How much the bars are scaled with editor.fontSize (fontSize.ts). */
  readonly uiScale: number
}

export interface PreviewInitialState {
  readonly os: OperatingSystem
  readonly document: DocumentInfo
  /** The text to render, as last sent by the editor (front matter included). */
  readonly text: string
  /** Where the editor is scrolled to, as last sent; null: do not follow it. */
  readonly scroll: SourceScrollPosition | null
  /** The editor's cursor line, to mark; null: mark nothing. */
  readonly cursor: number | null
  /** preview.css files: global, then the environment's. */
  readonly styles: UserStyleSheets
  readonly components: readonly ComponentSource[]
  /** The document's environment, null without one. */
  readonly environment: string | null
  /** The preview window is kept on top (it is pinned apart from its document). */
  readonly pinned: boolean
  /** `$...$` and `$$...$$` render as math (markdown.math.enabled). */
  readonly math: boolean
  readonly appearance: PreviewAppearance
  /**
   * Set for a hidden page that renders the document once, for export: it sends
   * the result back (`preview:exported`) once its code blocks are highlighted.
   */
  readonly export: PageExportOptions | null
}

/** Preview -> main, with a response. */
export interface PreviewApi {
  'preview:getInitialState': () => PreviewInitialState
  /**
   * Run a command in the preview window (its pin button...). It acts on the
   * preview where it is about the window, and on its document otherwise.
   */
  'preview:executeCommand': (id: CommandId) => void
  /**
   * The user scrolled the preview: where it now is (at most once a frame).
   * Passed on to the editor, which follows if its setting says so.
   */
  'preview:didScroll': (scroll: SourceScrollPosition) => void
  /**
   * The user double-clicked the preview: show that place in the editor. Main
   * focuses the document window if its setting says so.
   */
  'preview:revealInEditor': (target: SourceTarget) => void
  /** A task's checkbox was clicked: its document line, for the editor to change the box. */
  'preview:setTask': (toggle: TaskToggle) => void
  /** A link was clicked in the preview, other than to the page's own headings. */
  'preview:openLink': (href: string) => void
  /**
   * An image the document shows from disk (an `asta-resource:` URL), as a data:
   * URL to embed in an export; null if it is not an image or cannot be read.
   * Export pages only.
   */
  'preview:readImage': (url: string) => string | null
  /**
   * A font the page's stylesheets load (KaTeX's), by its URL, as a data: URL to
   * embed in an export; null for a URL that is no font of the app's pages.
   * Export pages only.
   */
  'preview:readFont': (url: string) => string | null
  /** The export page's result: a standalone HTML page. Export pages only. */
  'preview:exported': (html: string) => void
}

/** Main -> preview, fire and forget. */
export interface PreviewEvents {
  /**
   * The text changed. `scroll` is where the editor stands in the new text, to
   * keep a preview that follows it in place; null when unknown (main replaced
   * the text itself, for Open Recent File). `cursor`: the line to mark in it.
   */
  'preview:text': (text: string, scroll: SourceScrollPosition | null, cursor: number | null) => void
  /** The editor's cursor moved to another line: mark the block there (null: nothing). */
  'preview:cursor': (line: number | null) => void
  /** The editor was scrolled: follow it (null: stop following). */
  'preview:scroll': (scroll: SourceScrollPosition | null) => void
  /** The document was saved under another name. */
  'preview:document': (document: DocumentInfo) => void
  'preview:styles': (styles: UserStyleSheets) => void
  'preview:components': (components: readonly ComponentSource[]) => void
  'preview:environment': (name: string | null) => void
  /** The preview window was pinned or unpinned. */
  'preview:pinned': (pinned: boolean) => void
  /** markdown.math.enabled, for this document, after any settings change. */
  'preview:math': (enabled: boolean) => void
  /** The window's look, after any settings change. */
  'preview:appearance': (appearance: PreviewAppearance) => void
}

/** The preview answers no requests from main. */
export type PreviewRequests = Record<never, never>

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
