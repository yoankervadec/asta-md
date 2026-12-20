import type { AstaBridge } from '@shared/ipc/bridge'
import type { SourceScrollPosition } from '@shared/preview/ScrollMap'
import type { EditorController } from '../editor/EditorController'
import type { EditorScrollPosition } from '../editor/EditorScrollPosition'
import type { SettingsStore } from '../settings/SettingsStore'
import type { WindowStateStore } from '../window/WindowStateStore'

/** Pause in typing after which the preview is updated. */
const DELAY_MS = 150

const FOLLOW_SETTING = 'markdown.preview.scrollPreviewWithEditor'

/**
 * Keeps the document's preview window up to date while one is open: sends it
 * the text after each pause in typing, and where the editor is scrolled to
 * (when the setting says the preview follows). With no preview open, nothing
 * is sent.
 *
 * Two kinds of scroll news, because the preview stops following when the user
 * scrolls it: a scroll of the editor means "follow me" (preview:setScroll),
 * while the position sent with the text only keeps a preview that follows in
 * place as the text changes.
 *
 * Main opens the preview with the text as it is then; the text is sent again as
 * soon as this side learns the preview is open, in case of typing meanwhile.
 */
export class PreviewSync {
  private timer: ReturnType<typeof setTimeout> | undefined
  private open: boolean
  private follows: boolean

  constructor(
    private readonly bridge: AstaBridge,
    private readonly editor: EditorController,
    private readonly scroll: EditorScrollPosition,
    window: WindowStateStore,
    settings: SettingsStore
  ) {
    this.open = window.current.previewOpen
    this.follows = settings.current[FOLLOW_SETTING]
    window.subscribe(() => this.setOpen(window.current.previewOpen))
    settings.subscribe(() => this.setFollows(settings.current[FOLLOW_SETTING]))
    editor.onDidChangeDocument(() => this.schedule())
    scroll.onDidScroll((position) => {
      if (this.open && this.follows) this.sendScroll(position)
    })
  }

  /**
   * Another document replaced the editor's (Open Recent File). Main sent the
   * preview its text; it follows the editor from where the editor now is.
   */
  documentReplaced(): void {
    clearTimeout(this.timer)
    if (this.open && this.follows) this.followFromHere()
  }

  private setOpen(open: boolean): void {
    if (open === this.open) return
    this.open = open
    if (!open) return clearTimeout(this.timer)
    this.sendText()
    if (this.follows) this.followFromHere()
  }

  private setFollows(follows: boolean): void {
    if (follows === this.follows) return
    this.follows = follows
    if (!this.open) return
    if (follows) this.followFromHere()
    else this.sendScroll(null)
  }

  private schedule(): void {
    if (!this.open) return
    clearTimeout(this.timer)
    this.timer = setTimeout(() => this.sendText(), DELAY_MS)
  }

  private sendText(): void {
    clearTimeout(this.timer)
    const scroll = this.follows ? this.position() : null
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
    return this.scroll.read() ?? null
  }
}
