/**
 * How quickly a glide catches up with its target, as a time constant: it
 * covers about 63% of the remaining distance in this time, whatever the frame
 * rate. Short enough to feel attached, long enough to smooth out positions
 * arriving unevenly from the other window.
 */
const GLIDE_MS = 40

/**
 * Scrolls an element smoothly toward a target that may move while it does:
 * one window following another's scrolling (the scroll sync).
 *
 * The target is read again every frame, so new positions only change where the
 * glide is heading, and a continuous scroll gives one continuous movement. The
 * position is kept unrounded (scrollTop is rounded to device pixels, which
 * would stall the last small steps), and picked up from the element again
 * when something else moved it meanwhile (the user, or CodeMirror correcting
 * its height estimates).
 */
export class ScrollGlide {
  private target: () => number | undefined = () => undefined
  private frame: number | undefined
  private lastFrameTime: number | undefined
  private current = 0
  /** The scrollTop this glide last set, to notice another hand on it. */
  private written = NaN

  constructor(private readonly element: HTMLElement) {}

  get gliding(): boolean {
    return this.frame !== undefined
  }

  /** Glides toward `target()`, until it is reached or undefined, or stop() is called. */
  glide(target: () => number | undefined): void {
    this.target = target
    if (this.frame !== undefined) return
    this.current = this.element.scrollTop
    this.lastFrameTime = undefined
    this.frame = requestAnimationFrame(this.step)
  }

  /** Goes there at once, ending any glide. */
  jump(scrollTop: number): void {
    this.stop()
    this.write(scrollTop)
  }

  stop(): void {
    if (this.frame !== undefined) cancelAnimationFrame(this.frame)
    this.frame = undefined
  }

  private readonly step = (time: number): void => {
    const target = this.target()
    if (target === undefined) {
      this.frame = undefined
      return
    }
    if (Math.abs(this.element.scrollTop - this.written) > 1) this.current = this.element.scrollTop
    // The first frame's time can precede the request: count it as one frame.
    const elapsed =
      this.lastFrameTime === undefined
        ? 1000 / 60
        : Math.min(Math.max(time - this.lastFrameTime, 0), 100)
    this.lastFrameTime = time
    this.current += (target - this.current) * (1 - Math.exp(-elapsed / GLIDE_MS))
    const arrived = Math.abs(target - this.current) < 0.5
    this.write(arrived ? target : this.current)
    this.frame = arrived ? undefined : requestAnimationFrame(this.step)
  }

  private write(scrollTop: number): void {
    this.current = scrollTop
    this.element.scrollTop = scrollTop
    this.written = this.element.scrollTop
  }
}
