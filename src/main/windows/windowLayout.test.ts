import { describe, expect, it } from 'vitest'
import { previewBounds, sideBySideBounds } from './windowLayout'

const screen = { x: 0, y: 25, width: 1600, height: 1000 }

describe('previewBounds', () => {
  it('goes to the right of the document when it fits', () => {
    const document = { x: 100, y: 100, width: 700, height: 600 }
    expect(previewBounds(document, screen)).toEqual({ x: 808, y: 100, width: 700, height: 600 })
  })

  it('goes to the left when only the left has room', () => {
    const document = { x: 850, y: 100, width: 700, height: 600 }
    expect(previewBounds(document, screen)).toEqual({ x: 142, y: 100, width: 700, height: 600 })
  })

  it('gets narrower to fit beside the document', () => {
    const document = { x: 100, y: 100, width: 900, height: 600 }
    expect(previewBounds(document, screen)).toEqual({ x: 1008, y: 100, width: 592, height: 600 })
  })

  it('takes the larger side when neither fits the full width', () => {
    const document = { x: 500, y: 100, width: 900, height: 600 }
    // Right: 1600 - 1408 = 192. Left: 500 - 8 = 492.
    expect(previewBounds(document, screen)).toEqual({ x: 0, y: 100, width: 492, height: 600 })
  })

  it('cascades over the document when neither side has room', () => {
    const document = { x: 300, y: 100, width: 1000, height: 600 }
    expect(previewBounds(document, screen)).toEqual({ x: 322, y: 122, width: 1000, height: 600 })
  })

  it('keeps a cascaded preview on the screen', () => {
    const document = { x: 0, y: 25, width: 1600, height: 1000 }
    expect(previewBounds(document, screen)).toEqual(document)
  })

  it('works on a screen that does not start at 0', () => {
    const second = { x: 1600, y: 0, width: 1600, height: 1000 }
    const document = { x: 1700, y: 50, width: 700, height: 600 }
    expect(previewBounds(document, second)).toEqual({ x: 2408, y: 50, width: 700, height: 600 })
  })
})

describe('sideBySideBounds', () => {
  it('splits the screen in the middle, at full height', () => {
    expect(sideBySideBounds(screen)).toEqual({
      document: { x: 0, y: 25, width: 800, height: 1000 },
      preview: { x: 800, y: 25, width: 800, height: 1000 }
    })
  })

  it('gives an odd pixel to the preview, and follows the screen position', () => {
    expect(sideBySideBounds({ x: 1600, y: 0, width: 1441, height: 900 })).toEqual({
      document: { x: 1600, y: 0, width: 720, height: 900 },
      preview: { x: 2320, y: 0, width: 721, height: 900 }
    })
  })
})
