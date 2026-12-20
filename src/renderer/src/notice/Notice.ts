import { Store } from '../base/Store'

export interface NoticeState {
  /** What is shown; null: nothing. */
  readonly message: string | null
  /** Increases with each message, so the view restarts its fade for a repeat. */
  readonly id: number
}

/** How long a notice stays. */
const DURATION_MS = 4000

/**
 * A short message at the bottom right of the window that goes away by itself
 * (Word Count, when the status bar is hidden). Transient UI, like the command
 * bar: nothing stays on screen.
 */
export class Notice extends Store<NoticeState> {
  private timer: ReturnType<typeof setTimeout> | undefined

  constructor() {
    super({ message: null, id: 0 })
  }

  show(message: string): void {
    clearTimeout(this.timer)
    this.update({ message, id: this.current.id + 1 })
    this.timer = setTimeout(() => this.hide(), DURATION_MS)
  }

  hide(): void {
    clearTimeout(this.timer)
    if (this.current.message !== null) this.update({ message: null })
  }
}
