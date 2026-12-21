import type { Text } from '@codemirror/state'
import type { AstaBridge } from '@shared/ipc/bridge'
import type { SourceScrollPosition } from '@shared/preview/ScrollMap'
import type { Settings } from '@shared/settings/schema'
import type { EditorController } from '../editor/EditorController'
import type { EditorScroller } from '../editor/EditorScroller'
import type { EditorStatus } from '../editor/EditorStatus'
import { positionOfLine, revealPosition } from '../editor/reveal'
import { setTaskEdit } from '../editor/taskItems'
import type { SettingsStore } from '../settings/SettingsStore'
import type { WindowStateStore } from '../window/WindowStateStore'

/** Pause in typing after which the preview is updated. */
const DELAY_MS = 150

/**
 * The editor's side of its preview window, while one is open: sends it the
 * text after each pause in typing, and keeps the two scrolled to the same
 * place, each way as the settings say. With no preview open, nothing is sent.
 *
 * Scrolling: the window the user touched last leads, the other follows, and
 * only the leader reports its scrolling, so the two never chase each other.
 * - The editor scrolls (preview:setScroll): "follow me". The preview stops
 *   following once the user scrolls it.
 * - The position sent with the text only keeps a preview that follows in
 *   place as the text changes.
 * - The user scrolls the preview (preview:scrolled): the editor follows
 *   (EditorScroller), until the user touches the editor.
 * - A task's checkbox clicked in the preview (editor:setTask) ticks or clears
 *   its box in the text, without moving the cursor.
 * - A double-click in the preview (editor:reveal, sent once main has focused
 *   this window) puts the cursor there. The editor leads from then on: it
 *   scrolls only if the place is out of view, and the preview follows.
 *
 * The cursor: when it moves to another line, the preview marks the block there
 * (preview:setCursor). Once the text changed, the line goes with the next
 * text update instead, so it always refers to the text the preview shows.
 *
 * Main opens the preview with the text as it is then; the text is sent again as
 * soon as this side learns the preview is open, in case of typing meanwhile.
 */
export class PreviewSync {
  private timer: ReturnType<typeof setTimeout> | undefined
  private open: boolean
  /** The preview follows the editor's scrolling. */
  private previewFollows: boolean
  /** The editor follows the preview's scrolling. */
  private editorFollows: boolean
  /** The preview marks the cursor's block. */
  private markCursor: boolean
  /** The cursor line the preview was last sent; undefined: none sent to this preview. */
  private sentCursor: number | null | undefined
  /** The text the preview shows, as last sent (or as main sent it). */
  private sentText: Text | undefined

  constructor(
    private readonly bridge: AstaBridge,
    private readonly editor: EditorController,
    private readonly scroller: EditorScroller,
    private readonly status: EditorStatus,
    window: WindowStateStore,
    settings: SettingsStore
  ) {
    this.open = window.current.previewOpen
    this.previewFollows = settings.current['markdown.preview.scrollPreviewWithEditor']
    this.editorFollows = settings.current['markdown.preview.scrollEditorWithPreview']
    this.markCursor = settings.current['markdown.preview.markEditorSelection']
    status.subscribe(() => this.cursorMoved())
    window.subscribe(() => this.setOpen(window.current.previewOpen))
    settings.subscribe(() => this.settingsChanged(settings.current))
    editor.onDidChangeDocument(() => this.schedule())
    scroller.onDidScroll((position) => {
      if (this.open && this.previewFollows) this.sendScroll(position)
    })
    bridge.on('preview:scrolled', (position) => {
      if (this.open && this.editorFollows) scroller.follow(position)
    })
    bridge.on('editor:reveal', ({ line, text, before }) => {
      scroller.follow(null)
      const pos = positionOfLine(editor.document, line, text, before)
      revealPosition(editor, pos, 'nearest')
      editor.focus()
    })
    bridge.on('editor:setTask', (toggle) => {
      const edit = setTaskEdit(editor.document, toggle)
      if (!edit) return
      editor.apply(edit)
      // A click answers at once, without the pause meant for typing.
      if (this.open) this.sendText()
    })
  }

  /**
   * Another document replaced the editor's (Open Recent File). Main sent the
   * preview its text; it follows the editor from where the editor now is.
   */
  documentReplaced(): void {
    this.cancelText()
    this.sentText = this.editor.document
    this.scroller.follow(null)
    if (this.open && this.previewFollows) this.followFromHere()
  }

  private setOpen(open: boolean): void {
    if (open === this.open) return
    this.open = open
    if (!open) {
      this.cancelText()
      this.scroller.follow(null)
      this.sentCursor = undefined
      this.sentText = undefined
      return
    }
    this.sendText()
    if (this.previewFollows) this.followFromHere()
  }

  private settingsChanged(settings: Settings): void {
    const previewFollows = settings['markdown.preview.scrollPreviewWithEditor']
    if (previewFollows !== this.previewFollows) {
      this.previewFollows = previewFollows
      if (this.open && previewFollows) this.followFromHere()
      else if (this.open) this.sendScroll(null)
    }
    this.editorFollows = settings['markdown.preview.scrollEditorWithPreview']
    if (!this.editorFollows) this.scroller.follow(null)
    this.markCursor = settings['markdown.preview.markEditorSelection']
    this.cursorMoved()
  }

  private schedule(): void {
    if (!this.open) return
    clearTimeout(this.timer)
    this.timer = setTimeout(() => this.sendText(), DELAY_MS)
  }

  private sendText(): void {
    this.cancelText()
    const scroll = this.previewFollows ? this.position() : null
    const cursor = this.cursorLine()
    this.sentCursor = cursor
    this.sentText = this.editor.document
    const text = this.sentText.toString()
    void this.bridge.invoke('preview:setText', { text, scroll, cursor })
  }

  private cancelText(): void {
    clearTimeout(this.timer)
    this.timer = undefined
  }

  /**
   * The cursor may be on another line: tell the preview, unless the text
   * changed since it was sent: the line goes with the new text then.
   */
  private cursorMoved(): void {
    if (!this.open || this.editor.document !== this.sentText) return
    const line = this.cursorLine()
    if (line === this.sentCursor) return
    this.sentCursor = line
    void this.bridge.invoke('preview:setCursor', line)
  }

  /** The line for the preview to mark, 0-based; null: none. */
  private cursorLine(): number | null {
    return this.markCursor ? this.status.current.line - 1 : null
  }

  /** Tells the preview to follow the editor, from where it is now. */
  private followFromHere(): void {
    const position = this.position()
    if (position) this.sendScroll(position)
  }

  private sendScroll(position: SourceScrollPosition | null): void {
    void this.bridge.invoke('preview:setScroll', position)
  }

  /** Null while the editor is not shown: the preview keeps its place. */
  private position(): SourceScrollPosition | null {
    return this.scroller.read() ?? null
  }
}
