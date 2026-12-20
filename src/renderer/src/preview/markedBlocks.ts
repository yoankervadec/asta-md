import { isClosingMarker, readOpeningMarker } from '@shared/preview/sourceMarkers'

/** A block of the page between its two markers (sourceMarkers.ts), with its document lines. */
export interface MarkedBlock {
  readonly start: Comment
  readonly end: Comment
  /** 0-based document lines, `to` excluded. */
  readonly from: number
  readonly to: number
}

/**
 * Every marked block of the page, in the order they close: inner blocks
 * before the blocks around them. Markers that raw HTML split apart (an opening
 * tag in one block, the closing one in another) are not siblings: those
 * blocks are left out, since nothing lies between them as one piece.
 */
export function markedBlocks(content: HTMLElement): MarkedBlock[] {
  const walker = document.createTreeWalker(content, NodeFilter.SHOW_COMMENT)
  const open: { readonly start: Comment; readonly from: number; readonly to: number }[] = []
  const blocks: MarkedBlock[] = []
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const comment = node as Comment
    const lines = readOpeningMarker(comment.data)
    if (lines) {
      open.push({ start: comment, ...lines })
      continue
    }
    if (!isClosingMarker(comment.data)) continue
    const block = open.pop()
    if (block && block.start.parentNode === comment.parentNode) {
      blocks.push({ ...block, end: comment })
    }
  }
  return blocks
}

/** The nodes of a block: everything between its markers. */
export function* blockNodes(block: MarkedBlock): Generator<ChildNode> {
  for (let node = block.start.nextSibling; node && node !== block.end; node = node.nextSibling) {
    yield node
  }
}

const textRange = document.createRange()

/**
 * The vertical extent, on screen, of a block's nodes. Elements give their box;
 * text, the box of its lines (a Range over the text node's own content: a
 * Range placed between siblings would have to count them, which makes
 * measuring a long page slow). Nothing visible: undefined.
 */
export function blockExtent(block: MarkedBlock): { top: number; bottom: number } | undefined {
  let top = Infinity
  let bottom = -Infinity
  for (const node of blockNodes(block)) {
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
