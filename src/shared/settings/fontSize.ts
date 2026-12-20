/**
 * The editor font size, and how the window's chrome follows it.
 *
 * The title bar, status bar and command bar are drawn for the default size and
 * scaled by `uiScale`, so text and chrome grow together. The renderer applies it in
 * CSS (`--ui-scale`); the main process uses it to keep the native window buttons
 * centred in the taller title bar.
 */
export const FONT_SIZE = { min: 6, max: 72, default: 14 } as const

/** One step up (+1) or down (-1), in whole pixels, kept within the allowed range. */
export function stepFontSize(size: number, direction: 1 | -1): number {
  const next = Math.round(size) + direction
  return Math.min(FONT_SIZE.max, Math.max(FONT_SIZE.min, next))
}

/** How much bigger than at the default size the chrome is drawn: 1 at 14px. */
export function uiScale(fontSize: number): number {
  return fontSize / FONT_SIZE.default
}
