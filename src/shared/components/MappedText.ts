import type { LineIndex } from '../text/LineIndex'

/** Lines `from` to `to` (excluded), 0-based. */
export interface LineRange {
  readonly from: number
  readonly to: number
}

/**
 * Where the lines of a text come from in the document. The text handed to the
 * Markdown renderer is not always the document itself: front matter is cut,
 * component calls are replaced by their output, and children are rendered on
 * their own. This lets the renderer say which document lines each block shows
 * (for the preview's scroll sync).
 */
export interface SourceLines {
  /** The document lines that lines `from` to `to` (excluded) of the text come from. */
  range(from: number, to: number): LineRange
}

/**
 * Where a piece of text comes from, in document offsets: copied from the
 * document as is, starting at `from`, or produced from the range `from`-`to`
 * (by a component call there).
 */
export type TextOrigin =
  { readonly copiedFrom: number } | { readonly producedFrom: number; readonly to: number }

interface Piece {
  /** Offsets of the piece in the text. */
  readonly start: number
  readonly end: number
  readonly origin: TextOrigin
}

/** A text put together from pieces, each remembering where it comes from in the document. */
export class MappedText {
  private value = ''
  private readonly pieces: Piece[] = []

  get text(): string {
    return this.value
  }

  append(text: string, origin: TextOrigin): void {
    if (!text) return
    const start = this.value.length
    this.value += text
    this.pieces.push({ start, end: this.value.length, origin })
  }

  /** The document lines of each of the text's lines, worked out on first use. */
  sourceLines(document: LineIndex): SourceLines {
    let lines: PieceLines | undefined
    return {
      range: (from, to) =>
        (lines ??= new PieceLines(this.value, this.pieces, document)).range(from, to)
    }
  }
}

/** For each line of the text, the document lines it comes from. */
class PieceLines implements SourceLines {
  private readonly froms: number[] = []
  private readonly tos: number[] = []

  constructor(text: string, pieces: readonly Piece[], document: LineIndex) {
    let first = 0
    for (let start = 0; ;) {
      const newline = text.indexOf('\n', start)
      // The line's characters, its line break included.
      const end = newline < 0 ? text.length : newline + 1
      while (first < pieces.length && pieces[first].end <= start) first++
      let from = Infinity
      let to = -Infinity
      for (let i = first; i < pieces.length && pieces[i].start < end; i++) {
        const lines = linesOf(
          pieces[i],
          Math.max(start, pieces[i].start),
          Math.min(end, pieces[i].end),
          document
        )
        from = Math.min(from, lines.from)
        to = Math.max(to, lines.to)
      }
      if (from === Infinity) {
        // An empty last line, after the last piece: where the text before it ends.
        from = to = this.tos.at(-1) ?? 0
      }
      this.froms.push(from)
      this.tos.push(to)
      if (newline < 0) break
      start = newline + 1
    }
  }

  range(from: number, to: number): LineRange {
    const last = this.froms.length - 1
    const first = Math.min(Math.max(from, 0), last)
    const end = Math.min(Math.max(to - 1, first), last)
    let start = Infinity
    let stop = -Infinity
    for (let line = first; line <= end; line++) {
      start = Math.min(start, this.froms[line])
      stop = Math.max(stop, this.tos[line])
    }
    return { from: start, to: stop }
  }
}

/** The document lines of the characters `start` to `end` (excluded, not empty) of a piece. */
function linesOf(piece: Piece, start: number, end: number, document: LineIndex): LineRange {
  const origin = piece.origin
  if ('copiedFrom' in origin) {
    const shift = origin.copiedFrom - piece.start
    return { from: document.lineAt(start + shift), to: document.lineAt(end - 1 + shift) + 1 }
  }
  const last = Math.max(origin.producedFrom, origin.to - 1)
  return { from: document.lineAt(origin.producedFrom), to: document.lineAt(last) + 1 }
}
