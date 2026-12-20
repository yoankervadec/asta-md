import type { AstaBridge } from '@shared/ipc/bridge'
import type { EditorController } from '../editor/EditorController'
import type { WindowStateStore } from '../window/WindowStateStore'

/** Pause in typing after which the preview is updated. */
const DELAY_MS = 150

/**
 * Keeps the document's preview window up to date: while one is open, sends it
 * the text after each pause in typing. With no preview open, nothing is sent.
 *
 * Main opens the preview with the text as it is then; the text is sent again as
 * soon as this side learns the preview is open, in case of typing meanwhile.
 */
export class PreviewSync {
  private timer: ReturnType<typeof setTimeout> | undefined
  private open: boolean

  constructor(
    private readonly bridge: AstaBridge,
    private readonly editor: EditorController,
    window: WindowStateStore
  ) {
    this.open = window.current.previewOpen
    window.subscribe(() => this.setOpen(window.current.previewOpen))
    editor.onDidChangeDocument(() => this.schedule())
  }

  private setOpen(open: boolean): void {
    if (open === this.open) return
    this.open = open
    if (open) this.send()
    else clearTimeout(this.timer)
  }

  private schedule(): void {
    if (!this.open) return
    clearTimeout(this.timer)
    this.timer = setTimeout(() => this.send(), DELAY_MS)
  }

  private send(): void {
    clearTimeout(this.timer)
    void this.bridge.invoke('preview:setText', this.editor.document.toString())
  }
}
