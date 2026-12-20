import { describe, expect, it } from 'vitest'
import { fitOnScreen, presetBounds, previewBounds, sideBySideBounds } from './windowLayout'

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

describe('fitOnScreen', () => {
  const left = { x: 0, y: 25, width: 1600, height: 1000 }
  const right = { x: 1600, y: 0, width: 1920, height: 1080 }

  it('leaves a window that is on a screen where it is', () => {
    const window = { x: 100, y: 100, width: 700, height: 600 }
    expect(fitOnScreen(window, [left, right])).toEqual(window)
  })

  it('moves a window hanging off a screen fully onto it', () => {
    expect(fitOnScreen({ x: 1200, y: 600, width: 700, height: 600 }, [left])).toEqual({
      x: 900,
      y: 425,
      width: 700,
      height: 600
    })
  })

  it('picks the screen the window overlaps most', () => {
    // 100 px on the left screen, 600 on the right one.
    expect(fitOnScreen({ x: 1500, y: 100, width: 700, height: 600 }, [left, right])).toEqual({
      x: 1600,
      y: 100,
      width: 700,
      height: 600
    })
  })

  it('brings back a window from a screen that is gone, to the nearest one', () => {
    expect(fitOnScreen({ x: 2000, y: 100, width: 700, height: 600 }, [left])).toEqual({
      x: 900,
      y: 100,
      width: 700,
      height: 600
    })
  })

  it('shrinks a window larger than the screen', () => {
    expect(fitOnScreen({ x: -50, y: 0, width: 3000, height: 2000 }, [left])).toEqual(left)
  })

  it('changes nothing without screens', () => {
    const window = { x: 5000, y: 5000, width: 700, height: 600 }
    expect(fitOnScreen(window, [])).toEqual(window)
  })
})

describe('presetBounds', () => {
  const window = { x: 400, y: 200, width: 700, height: 500 }
  // A screen whose width does not divide by three, and not at the origin.
  const area = { x: 100, y: 25, width: 1601, height: 1000 }

  it('puts the window in the left third, at full height', () => {
    expect(presetBounds('leftThird', window, area)).toEqual({
      x: 100,
      y: 25,
      width: 533,
      height: 1000
    })
  })

  it('puts the window in the right third, against the right edge', () => {
    expect(presetBounds('rightThird', window, area)).toEqual({
      x: 1168,
      y: 25,
      width: 533,
      height: 1000
    })
  })

  it('makes the window full height, keeping its left edge and width', () => {
    expect(presetBounds('fullHeight', window, area)).toEqual({
      x: 400,
      y: 25,
      width: 700,
      height: 1000
    })
  })

  it('makes the window full width, keeping its top edge and height', () => {
    expect(presetBounds('fullWidth', window, area)).toEqual({
      x: 100,
      y: 200,
      width: 1601,
      height: 500
    })
  })

  it('brings back on screen a window hanging off its edge', () => {
    const offRight = { x: 1500, y: 900, width: 700, height: 500 }
    expect(presetBounds('fullHeight', offRight, area)).toMatchObject({ x: 1001, width: 700 })
    expect(presetBounds('fullWidth', offRight, area)).toMatchObject({ y: 525, height: 500 })
  })

  it('narrows a window wider than the screen to full height', () => {
    const wide = { x: 0, y: 0, width: 2000, height: 1200 }
    expect(presetBounds('fullHeight', wide, area)).toEqual({
      x: 100,
      y: 25,
      width: 1601,
      height: 1000
    })
    expect(presetBounds('fullWidth', wide, area)).toEqual({
      x: 100,
      y: 25,
      width: 1601,
      height: 1000
    })
  })
})
