import { describe, expect, it } from 'vitest'
import { ScrollMap, viewportFraction, type SourceBlock } from './ScrollMap'

function block(from: number, to: number, top: number, bottom: number): SourceBlock {
  return { from, to, top, bottom }
}

describe('viewportFraction', () => {
  it('slides from the top of the viewport to its bottom as the scroll goes', () => {
    expect(viewportFraction(0, 1000, 200)).toBe(0)
    expect(viewportFraction(400, 1000, 200)).toBe(0.5)
    expect(viewportFraction(800, 1000, 200)).toBe(1)
  })

  it('stays at the top when nothing scrolls', () => {
    expect(viewportFraction(0, 200, 200)).toBe(0)
  })
})

describe('ScrollMap', () => {
  // A heading (line 0), a blank line, a paragraph (lines 2-3), in a 500 px page.
  const blocks = [block(0, 1, 20, 60), block(2, 4, 80, 140)]
  const map = ScrollMap.build(blocks, 4, 500)

  it('puts a block first line at its top', () => {
    expect(map.heightAt(2)).toBe(80)
  })

  it('spreads a block lines over its height', () => {
    expect(map.heightAt(2.5)).toBe(95)
    expect(map.heightAt(3)).toBe(110)
  })

  it('puts line 0 at the top of the page, whatever comes first', () => {
    expect(map.heightAt(0)).toBe(0)
    expect(map.heightAt(0.5)).toBe(30)
    // Front matter (lines 0-2) renders nothing: it spans the top padding.
    const frontMatter = ScrollMap.build([block(3, 4, 16, 50)], 4, 100)
    expect(frontMatter.heightAt(0)).toBe(0)
    expect(frontMatter.heightAt(1.5)).toBe(8)
  })

  it('puts the lines between two blocks across the gap between them', () => {
    expect(map.heightAt(1)).toBe(60)
    expect(map.heightAt(1.5)).toBe(70)
  })

  it('maps the space around the text to the top and bottom of the page', () => {
    expect(map.heightAt(-1)).toBe(0)
    expect(map.heightAt(4)).toBe(140)
    expect(map.heightAt(5)).toBe(500)
    expect(map.heightAt(9)).toBe(500)
  })

  it('lines up a block that follows another without a blank line with its top', () => {
    const adjacent = ScrollMap.build([block(0, 1, 0, 40), block(1, 2, 60, 100)], 2, 100)
    expect(adjacent.heightAt(1)).toBe(60)
    expect(adjacent.heightAt(0.5)).toBe(30)
  })

  it('takes the outermost block of those starting on the same line', () => {
    // A list (lines 0-3), its first item (0-1) inside it, a little lower.
    const nested = ScrollMap.build([block(1, 4, 10, 200), block(1, 2, 12, 100)], 4, 300)
    expect(nested.heightAt(1)).toBe(10)
    expect(nested.heightAt(2)).toBe(100)
    expect(nested.heightAt(4)).toBe(200)
  })

  it('spans all the blocks produced from the same lines (a component call)', () => {
    const output = ScrollMap.build([block(3, 6, 100, 150), block(3, 6, 170, 260)], 6, 300)
    expect(output.heightAt(3)).toBe(100)
    expect(output.heightAt(6)).toBe(260)
  })

  it('leaves out blocks that would make the page go back up (columns)', () => {
    const columns = ScrollMap.build(
      [block(0, 2, 0, 300), block(2, 4, 0, 200), block(5, 6, 320, 360)],
      6,
      400
    )
    const heights = [0, 1, 2, 3, 4, 5, 6].map((line) => columns.heightAt(line))
    expect(heights).toEqual([...heights].sort((a, b) => a - b))
    expect(columns.heightAt(5)).toBe(320)
  })

  it('ignores blocks with no lines or upside down', () => {
    const odd = ScrollMap.build([block(2, 2, 50, 60), block(1, 2, 80, 70)], 3, 100)
    // Nothing but the page itself: line 0 at the top, line 4 at the bottom.
    expect(odd.heightAt(1)).toBe(25)
  })

  it('puts the line where it is in the editor viewport, within the scroll range', () => {
    // Line 2 at 80: a quarter down a 100 px viewport means scrolling to 55.
    expect(map.scrollTopFor({ line: 2, viewport: 0.25 }, 100)).toBe(55)
    expect(map.scrollTopFor({ line: 0, viewport: 0.5 }, 100)).toBe(0)
    expect(map.scrollTopFor({ line: 5, viewport: 1 }, 100)).toBe(400)
  })

  it('finds the line at a height, the inverse of heightAt', () => {
    for (const line of [0, 0.5, 1, 1.5, 2, 2.5, 3, 4, 4.5, 5]) {
      expect(map.lineAt(map.heightAt(line))).toBeCloseTo(line)
    }
    expect(map.lineAt(-10)).toBe(0)
    expect(map.lineAt(9999)).toBe(5)
  })

  it('reads where a scrolled page is, the inverse of scrollTopFor', () => {
    expect(map.positionAt(0, 100)).toEqual({ line: 0, viewport: 0 })
    expect(map.positionAt(400, 100)).toEqual({ line: 5, viewport: 1 })
    const middle = map.positionAt(55, 100)
    expect(map.scrollTopFor(middle, 100)).toBeCloseTo(55)
  })

  it('takes the last of the lines sharing a height', () => {
    // Front matter (lines 0-2) renders nothing; nor does line 3 here.
    const flat = ScrollMap.build([block(3, 4, 0, 0), block(4, 5, 0, 40)], 5, 100)
    expect(flat.lineAt(0)).toBe(4)
  })

  it('reaches the top and the end of the page with the editor', () => {
    expect(map.scrollTopFor({ line: 0, viewport: 0 }, 100)).toBe(0)
    expect(map.scrollTopFor({ line: 5, viewport: 1 }, 100)).toBe(400)
  })
})
