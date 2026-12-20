/*
 * Where windows go on the screen. Pure geometry, so it is tested without Electron.
 * `workArea` is always the screen in question, without the menu bar and Dock.
 */

export interface Bounds {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

/** Space between the document window and its preview. */
const GAP = 8
/** A preview narrower than this is not worth placing beside the document. */
export const MIN_PREVIEW_WIDTH = 420
/** Offset of the preview over its document when there is no room beside it. */
const CASCADE_OFFSET = 22

/**
 * Where a new preview window goes: beside its document, on the right if it fits
 * on the screen, else on the left, at the same height and as wide as the
 * document (or narrower, down to MIN_PREVIEW_WIDTH, to fit). With no room on
 * either side, it is cascaded over the document, like a new document window.
 */
export function previewBounds(document: Bounds, workArea: Bounds): Bounds {
  const { y, height } = document
  const spaceRight = workArea.x + workArea.width - (document.x + document.width + GAP)
  const spaceLeft = document.x - GAP - workArea.x
  const width = Math.min(document.width, Math.max(spaceRight, spaceLeft))

  if (width >= MIN_PREVIEW_WIDTH) {
    const x = spaceRight >= width ? document.x + document.width + GAP : document.x - GAP - width
    return { x, y, width, height }
  }

  const x = Math.min(document.x + CASCADE_OFFSET, workArea.x + workArea.width - document.width)
  const top = Math.min(y + CASCADE_OFFSET, workArea.y + workArea.height - height)
  return {
    x: Math.max(x, workArea.x),
    y: Math.max(top, workArea.y),
    width: document.width,
    height
  }
}

/**
 * The screen split in the middle, both halves at full height: the document on
 * the left, its preview on the right. An odd pixel goes to the preview.
 */
export function sideBySideBounds(workArea: Bounds): { document: Bounds; preview: Bounds } {
  const half = Math.floor(workArea.width / 2)
  return {
    document: { x: workArea.x, y: workArea.y, width: half, height: workArea.height },
    preview: {
      x: workArea.x + half,
      y: workArea.y,
      width: workArea.width - half,
      height: workArea.height
    }
  }
}

/**
 * The places a window can be sent to with one command, on its own screen:
 *   leftThird / rightThird  a third of the screen's width, at full height
 *   fullHeight              full height; keeps its left edge and width
 *   fullWidth               full width; keeps its top edge and height
 */
export type WindowPreset = 'leftThird' | 'rightThird' | 'fullHeight' | 'fullWidth'

/**
 * Where a window goes for a preset. What the preset keeps (the width for Full
 * Height...) is kept, except that the window stays on the screen: too wide, it
 * is narrowed; hanging off an edge, it is moved just enough to be back on it.
 * An odd pixel of the screen's width goes to the other two thirds.
 */
export function presetBounds(preset: WindowPreset, window: Bounds, workArea: Bounds): Bounds {
  const third = Math.floor(workArea.width / 3)
  const right = workArea.x + workArea.width
  const bottom = workArea.y + workArea.height
  switch (preset) {
    case 'leftThird':
      return { x: workArea.x, y: workArea.y, width: third, height: workArea.height }
    case 'rightThird':
      return { x: right - third, y: workArea.y, width: third, height: workArea.height }
    case 'fullHeight': {
      const width = Math.min(window.width, workArea.width)
      const x = clamp(window.x, workArea.x, right - width)
      return { x, y: workArea.y, width, height: workArea.height }
    }
    case 'fullWidth': {
      const height = Math.min(window.height, workArea.height)
      const y = clamp(window.y, workArea.y, bottom - height)
      return { x: workArea.x, y, width: workArea.width, height }
    }
  }
}

/**
 * Where a window saved in an earlier session goes now that the screens may have
 * changed (a display unplugged, a smaller resolution). It goes on the screen it
 * overlaps most, else the nearest one, shrunk to fit if needed and moved just
 * enough to be fully on it. A window already fully on a screen does not move.
 */
export function fitOnScreen(bounds: Bounds, workAreas: readonly Bounds[]): Bounds {
  const area = mostOverlapped(bounds, workAreas) ?? nearest(bounds, workAreas)
  if (!area) return bounds
  const width = Math.min(bounds.width, area.width)
  const height = Math.min(bounds.height, area.height)
  return {
    x: clamp(bounds.x, area.x, area.x + area.width - width),
    y: clamp(bounds.y, area.y, area.y + area.height - height),
    width,
    height
  }
}

function overlap(a: Bounds, b: Bounds): number {
  const width = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)
  const height = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
  return width > 0 && height > 0 ? width * height : 0
}

function mostOverlapped(bounds: Bounds, areas: readonly Bounds[]): Bounds | undefined {
  let best: Bounds | undefined
  let bestOverlap = 0
  for (const area of areas) {
    const value = overlap(bounds, area)
    if (value > bestOverlap) {
      best = area
      bestOverlap = value
    }
  }
  return best
}

/** The area whose centre is closest to the window's centre. */
function nearest(bounds: Bounds, areas: readonly Bounds[]): Bounds | undefined {
  const centre = (b: Bounds): [number, number] => [b.x + b.width / 2, b.y + b.height / 2]
  const [cx, cy] = centre(bounds)
  let best: Bounds | undefined
  let bestDistance = Infinity
  for (const area of areas) {
    const [ax, ay] = centre(area)
    const distance = (ax - cx) ** 2 + (ay - cy) ** 2
    if (distance < bestDistance) {
      best = area
      bestDistance = distance
    }
  }
  return best
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(value, max))
}
