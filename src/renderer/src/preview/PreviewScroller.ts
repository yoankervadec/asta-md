import { ScrollMap, type SourceBlock, type SourceScrollPosition } from '@shared/preview/ScrollMap'
import { isClosingMarker, readOpeningMarker } from '@shared/preview/sourceMarkers'

/**
 * How quickly the preview catches up with the editor, as a time constant: it
 * covers about 63% of the remaining distance in this time, whatever the frame
 * rate. Short enough to feel attached, long enough to smooth out positions
 * arriving unevenly from the other window.
 */
const GLIDE_MS = 40

/** Keys that scroll the page: pressing one means the user scrolls the preview. */
const SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '])

/**
 * Scrolls the preview along with the editor (see ScrollMap.ts for how a place
 * in the text becomes a place in the page).
 *
 * - A scroll of the editor glides the preview to the same place. While it
 *   glides, new positions only move its destination, so a continuous scroll
 *   gives one continuous movement.
 * - A change of the page (new text, an image loading, a resize) puts it back
 *   in place at once, before anything is painted, so the text in view does
 *   not jump.
 * - Scrolling the preview yourself (wheel, keys, scroll bar, or a click, which
 *   may start a selection) stops it following, until the editor scrolls again.
 *
 * Where the blocks are (the ScrollMap) is measured once per layout, and only
 * while following: a scroll then costs a binary search, with no layout read.
 */
export class PreviewScroller {
  /** The editor's last position, while the preview follows it. */
  private position: SourceScrollPosition | null = null
  private lineCount = 1
  private map: ScrollMap | undefined
  /** The layout the map was measured in, to tell real resizes from repeats. */
  private mapLayout = ''

  /** Where the glide is heading, and where it is: unrounded, unlike scrollTop. */
  private target = 0
  private current = 0
  private frame: number | undefined
  private lastFrameTime: number | undefined

  constructor(
    private readonly scroller: HTMLElement,
    private readonly content: HTMLElement
  ) {
    const resizes = new ResizeObserver(() => this.layoutChanged())
    resizes.observe(content)
    resizes.observe(scroller)

    const takeOver = (): void => this.follow(null)
    scroller.addEventListener('wheel', takeOver, { passive: true })
    scroller.addEventListener('pointerdown', takeOver)
    window.addEventListener('keydown', (event) => {
      if (SCROLL_KEYS.has(event.key)) takeOver()
    })
  }

  /**
   * Follows the editor from now on, gliding to `position` (jumping there when
   * `glide` is false). Null: stops following, and stays where it is.
   */
  follow(position: SourceScrollPosition | null, glide = true): void {
    this.position = position
    if (position) this.scrollTo(position, glide)
    else this.stopGliding()
  }

  /**
   * The page was rendered again, from a text of `lineCount` lines. `position`
   * is where the editor stands in that text, when known. A preview that
   * follows the editor goes back in place.
   */
  rendered(lineCount: number, position: SourceScrollPosition | null): void {
    this.lineCount = lineCount
    this.map = undefined
    if (!this.position) return
    if (position) this.position = position
    this.scrollTo(this.position, false)
  }

  /** Called before paint, after an image loaded, the window was resized... */
  private layoutChanged(): void {
    if (!this.position || this.layout() === this.mapLayout) return
    this.map = undefined
    this.scrollTo(this.position, false)
  }

  /** Glides there, or jumps; a glide under way just changes its destination. */
  private scrollTo(position: SourceScrollPosition, glide: boolean): void {
    this.target = this.scrollMap().scrollTopFor(position, this.scroller.clientHeight)
    if (this.frame !== undefined) return
    if (!glide) {
      this.current = this.target
      this.scroller.scrollTop = this.target
      return
    }
    this.current = this.scroller.scrollTop
    this.lastFrameTime = undefined
    this.frame = requestAnimationFrame(this.step)
  }

  private readonly step = (time: number): void => {
    // The first frame's time can precede the request: count it as one frame.
    const elapsed =
      this.lastFrameTime === undefined ? 1000 / 60 : Math.min(time - this.lastFrameTime, 100)
    this.lastFrameTime = time
    this.current += (this.target - this.current) * (1 - Math.exp(-Math.max(elapsed, 0) / GLIDE_MS))
    const arrived = Math.abs(this.target - this.current) < 0.5
    if (arrived) this.current = this.target
    this.scroller.scrollTop = this.current
    this.frame = arrived ? undefined : requestAnimationFrame(this.step)
  }

  private stopGliding(): void {
    if (this.frame !== undefined) cancelAnimationFrame(this.frame)
    this.frame = undefined
  }

  private scrollMap(): ScrollMap {
    if (!this.map) {
      this.mapLayout = this.layout()
      const blocks = measureBlocks(this.content, this.scroller)
      this.map = ScrollMap.build(blocks, this.lineCount, this.scroller.scrollHeight)
    }
    return this.map
  }

  /** The sizes the map depends on. */
  private layout(): string {
    const { offsetWidth, offsetHeight } = this.content
    return `${offsetWidth}x${offsetHeight}/${this.scroller.clientHeight}`
  }
}

/**
 * The marked blocks of the page (sourceMarkers.ts), with where each one is,
 * from the top of the scrolled content. A block is everything between its two
 * markers, usually one element: its extent is the union of what lies there.
 * Markers that raw HTML split apart (an opening tag in one block, the closing
 * one in another) are not siblings: those blocks are left out.
 */
function measureBlocks(content: HTMLElement, scroller: HTMLElement): SourceBlock[] {
  const origin = scroller.getBoundingClientRect().top - scroller.scrollTop
  const walker = document.createTreeWalker(content, NodeFilter.SHOW_COMMENT)
  const open: { readonly marker: Comment; readonly from: number; readonly to: number }[] = []
  const blocks: SourceBlock[] = []
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const comment = node as Comment
    const lines = readOpeningMarker(comment.data)
    if (lines) {
      open.push({ marker: comment, ...lines })
      continue
    }
    if (!isClosingMarker(comment.data)) continue
    const block = open.pop()
    const extent = block && extentBetween(block.marker, comment)
    if (!block || !extent) continue
    blocks.push({
      from: block.from,
      to: block.to,
      top: extent.top - origin,
      bottom: extent.bottom - origin
    })
  }
  return blocks
}

const textRange = document.createRange()

/**
 * The vertical extent, on screen, of the nodes between two sibling markers.
 * Elements give their box; text, the box of its lines (a Range over the text
 * node's own content: a Range placed between siblings would have to count them,
 * which makes measuring a long page slow). Nothing visible: undefined.
 */
function extentBetween(start: Comment, end: Comment): { top: number; bottom: number } | undefined {
  if (start.parentNode !== end.parentNode) return undefined
  let top = Infinity
  let bottom = -Infinity
  for (let node = start.nextSibling; node && node !== end; node = node.nextSibling) {
    let rect: DOMRect
    if (node instanceof Element) rect = node.getBoundingClientRect()
    else if (node instanceof Text && node.data.trim()) {
      textRange.selectNodeContents(node)
      rect = textRange.getBoundingClientRect()
    } else continue
    if (rect.width === 0 && rect.height === 0) continue
    top = Math.min(top, rect.top)
    bottom = Math.max(bottom, rect.bottom)
  }
  return top <= bottom ? { top, bottom } : undefined
}
