import { blockExtent, blockNodes, markedBlocks, type MarkedBlock } from './markedBlocks'

/** On the elements of the block that holds the editor's cursor. */
const BLOCK_CLASS = 'asta-cursor-block'

/**
 * Marks the block of the page that holds the editor's cursor: the innermost
 * marked block whose lines include the cursor's line (a list item rather than
 * its list). On a line no block shows (a blank line, front matter), nothing
 * is marked.
 *
 * The mark is a bar in the page's left margin (`.asta-cursor-bar`), beside
 * the block, at the same place whatever the block is (a nested list item, an
 * image, a table). It lives beside the document, not in it, so the
 * document's `:first-child` rules are untouched. The block's elements also
 * get the `asta-cursor-block` class, for a preview.css that wants to style
 * the block itself.
 */
export class CursorMarker {
  private line: number | null = null
  private block: MarkedBlock | undefined
  private marked: Element[] = []
  private readonly bar: HTMLElement

  /** `content`: the rendered document, inside `scroller`, its scrolled frame. */
  constructor(
    private readonly content: HTMLElement,
    private readonly scroller: HTMLElement
  ) {
    this.bar = document.createElement('div')
    this.bar.className = 'asta-cursor-bar'
    this.bar.hidden = true
    scroller.append(this.bar)
    // Images loading, the window resized: the block moved.
    const resizes = new ResizeObserver(() => this.place())
    resizes.observe(content)
    resizes.observe(scroller)
  }

  /** The cursor is on `line` (0-based); null: mark nothing. */
  show(line: number | null): void {
    if (line === this.line) return
    this.line = line
    this.apply()
  }

  /** The page was rendered again: its blocks may be new, or kept with new line numbers. */
  rendered(): void {
    this.apply()
  }

  private apply(): void {
    for (const element of this.marked) element.classList.remove(BLOCK_CLASS)
    this.marked = []
    this.block = this.line === null ? undefined : innermostAt(markedBlocks(this.content), this.line)
    if (this.block) {
      for (const node of blockNodes(this.block)) {
        if (!(node instanceof Element)) continue
        node.classList.add(BLOCK_CLASS)
        this.marked.push(node)
      }
    }
    this.place()
  }

  /** Puts the bar beside the block, or hides it. */
  private place(): void {
    const extent = this.block && blockExtent(this.block)
    this.bar.hidden = !extent
    if (!extent) return
    const origin = this.scroller.getBoundingClientRect().top - this.scroller.scrollTop
    this.bar.style.top = `${extent.top - origin}px`
    this.bar.style.left = `${this.content.offsetLeft}px`
    this.bar.style.height = `${extent.bottom - extent.top}px`
  }
}

/** The narrowest block showing `line`; of two as wide, the inner one (it closes first). */
function innermostAt(blocks: readonly MarkedBlock[], line: number): MarkedBlock | undefined {
  let found: MarkedBlock | undefined
  for (const block of blocks) {
    if (block.from > line || line >= block.to) continue
    if (!found || block.to - block.from < found.to - found.from) found = block
  }
  return found
}
