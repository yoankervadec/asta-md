import type { AstaBridge } from '@shared/ipc/bridge'
import type { SourceScrollPosition } from '@shared/preview/ScrollMap'
import type { Settings } from '@shared/settings/schema'
import type { EditorController } from '../editor/EditorController'
import type { EditorScroller } from '../editor/EditorScroller'
import { positionOfLine, revealPosition } from '../editor/reveal'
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
 * - A double-click in the preview (editor:reveal, sent once main has focused
 *   this window) puts the cursor there. The editor leads from then on: it
 *   scrolls only if the place is out of view, and the preview follows.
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

  constructor(
    private readonly bridge: AstaBridge,
    private readonly editor: EditorController,
    private readonly scroller: EditorScroller,
    window: WindowStateStore,
    settings: SettingsStore
  ) {
    this.open = window.current.previewOpen
    this.previewFollows = settings.current['markdown.preview.scrollPreviewWithEditor']
    this.editorFollows = settings.current['markdown.preview.scrollEditorWithPreview']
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
      editor.apply(revealPosition(editor.state, pos, 'nearest'))
      editor.focus()
    })
  }

  /**
   * Another document replaced the editor's (Open Recent File). Main sent the
   * preview its text; it follows the editor from where the editor now is.
   */
  documentReplaced(): void {
    clearTimeout(this.timer)
    this.scroller.follow(null)
    if (this.open && this.previewFollows) this.followFromHere()
  }

  private setOpen(open: boolean): void {
    if (open === this.open) return
    this.open = open
    if (!open) {
      clearTimeout(this.timer)
      this.scroller.follow(null)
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
  }

  private schedule(): void {
    if (!this.open) return
    clearTimeout(this.timer)
    this.timer = setTimeout(() => this.sendText(), DELAY_MS)
  }

  private sendText(): void {
    clearTimeout(this.timer)
    const scroll = this.previewFollows ? this.position() : null
    void this.bridge.invoke('preview:setText', { text: this.editor.document.toString(), scroll })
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
