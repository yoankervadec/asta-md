/*
 * Scroll sync: the preview and the editor follow each other through positions
 * in the text, not pixels, since the two show the same text at different
 * heights.
 *
 * The window being scrolled reports a SourceScrollPosition: the line at an
 * anchor in its viewport, and where that anchor is. The anchor slides with the
 * scroll, from the top of the viewport at the top of the document to its
 * bottom at the end (viewportFraction), so both windows reach their top and
 * their bottom together. The other window puts the same line at the same place
 * in its own viewport. The preview finds lines in its page with a ScrollMap of
 * its rendered blocks, both ways (heightAt, lineAt).
 */

/** Where a window is scrolled to, as a place in the document's text. */
export interface SourceScrollPosition {
  /**
   * The line at the anchor, 0-based and fractional: 2.5 is halfway down the
   * third line (a long paragraph wraps over many rows). 0 in the space above
   * the first line; past the last line in the space below it, up to the line
   * count + 1.
   */
  readonly line: number
  /** Where the anchor is in the viewport: 0 at its top, 1 at its bottom. */
  readonly viewport: number
}

/** A rendered block: the document lines it shows, and where it is (from the top of the scrolled content). */
export interface SourceBlock {
  readonly from: number
  /** Excluded. */
  readonly to: number
  readonly top: number
  readonly bottom: number
}

/**
 * Where the anchor is in a viewport scrolled to `scrollTop`: 0 (the top) when
 * scrolled to the top, 1 (the bottom) when scrolled to the end, in proportion
 * between the two.
 */
export function viewportFraction(
  scrollTop: number,
  scrollHeight: number,
  clientHeight: number
): number {
  const range = scrollHeight - clientHeight
  return range > 0 ? Math.min(Math.max(scrollTop / range, 0), 1) : 0
}

/**
 * The heights at which the document's lines are shown in a rendered page,
 * from its blocks: each block's first line at its top, the line after its
 * last at its bottom, and the lines in between in proportion. Lines between
 * blocks (blank lines, front matter) fall between the two blocks' edges, so
 * the mapping has no jumps. Line 0 is always the top of the page, so that
 * an editor scrolled to its top shows the preview from its top, whatever
 * comes first (front matter renders nothing).
 *
 * A line where one block ends and the next starts is placed at the next one's
 * top: block starts line up exactly. Blocks out of order with the text (side
 * by side in columns, floated) are left out, so the heights only go down as
 * lines go on.
 */
export class ScrollMap {
  private constructor(
    /** Strictly increasing. */
    private readonly lines: readonly number[],
    /** Never decreasing. */
    private readonly heights: readonly number[]
  ) {}

  /**
   * `lineCount` lines in the document, `height` the page's whole scrollable
   * height. Its top is line 0 and its bottom the line count + 1, as in
   * SourceScrollPosition.
   */
  static build(blocks: readonly SourceBlock[], lineCount: number, height: number): ScrollMap {
    const starts = new Map<number, number>()
    const ends = new Map<number, number>()
    for (const block of blocks) {
      if (!(block.bottom >= block.top) || block.to <= block.from) continue
      starts.set(block.from, Math.min(starts.get(block.from) ?? Infinity, block.top))
      ends.set(block.to, Math.max(ends.get(block.to) ?? -Infinity, block.bottom))
    }
    const candidates = [...new Set([...starts.keys(), ...ends.keys()])]
      .filter((line) => line > 0 && line < lineCount + 1)
      .sort((a, b) => a - b)

    const lines = [0]
    const heights = [0]
    for (const line of candidates) {
      const y = starts.get(line) ?? ends.get(line)!
      if (y < heights.at(-1)! || y > height) continue
      lines.push(line)
      heights.push(y)
    }
    lines.push(lineCount + 1)
    heights.push(Math.max(height, heights.at(-1)!))
    return new ScrollMap(lines, heights)
  }

  /** The height at which a (fractional) line is shown. */
  heightAt(line: number): number {
    const { lines, heights } = this
    if (line <= lines[0]) return heights[0]
    const last = lines.length - 1
    if (line >= lines[last]) return heights[last]
    let low = 0
    let high = last
    while (high - low > 1) {
      const middle = (low + high) >> 1
      if (lines[middle] <= line) low = middle
      else high = middle
    }
    const progress = (line - lines[low]) / (lines[high] - lines[low])
    return heights[low] + progress * (heights[high] - heights[low])
  }

  /**
   * The (fractional) line shown at a height: the inverse of heightAt. Where
   * several lines share a height (nothing rendered between them), the last.
   */
  lineAt(height: number): number {
    const { lines, heights } = this
    const last = lines.length - 1
    if (height >= heights[last]) return lines[last]
    if (height < heights[0]) return lines[0]
    // The last point at or above the height: the next one is strictly below it.
    let low = 0
    let high = last
    while (high - low > 1) {
      const middle = (low + high) >> 1
      if (heights[middle] <= height) low = middle
      else high = middle
    }
    const progress = (height - heights[low]) / (heights[high] - heights[low])
    return lines[low] + progress * (lines[high] - lines[low])
  }

  /** Where this page, `clientHeight` high and scrolled to `scrollTop`, is: the inverse of scrollTopFor. */
  positionAt(scrollTop: number, clientHeight: number): SourceScrollPosition {
    const viewport = viewportFraction(scrollTop, this.heights.at(-1)!, clientHeight)
    return { line: this.lineAt(scrollTop + viewport * clientHeight), viewport }
  }

  /**
   * The scroll offset that puts the position's line where it is in the other
   * window's viewport, in a viewport `clientHeight` high.
   */
  scrollTopFor(position: SourceScrollPosition, clientHeight: number): number {
    const max = Math.max(this.heights.at(-1)! - clientHeight, 0)
    const top = this.heightAt(position.line) - position.viewport * clientHeight
    return Math.min(Math.max(top, 0), max)
  }
}
