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
