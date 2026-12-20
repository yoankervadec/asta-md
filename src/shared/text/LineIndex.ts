/**
 * The lines of a text, to turn character offsets into line numbers quickly
 * (a binary search over the offsets where lines start). Lines are 0-based.
 */
export class LineIndex {
  /** Offset where each line starts. */
  private readonly starts: number[] = [0]

  constructor(text: string) {
    for (let i = text.indexOf('\n'); i >= 0; i = text.indexOf('\n', i + 1)) this.starts.push(i + 1)
  }

  get lineCount(): number {
    return this.starts.length
  }

  /** The line holding the character at `offset`; a line break belongs to the line it ends. */
  lineAt(offset: number): number {
    let low = 0
    let high = this.starts.length - 1
    while (low < high) {
      const middle = (low + high + 1) >> 1
      if (this.starts[middle] <= offset) low = middle
      else high = middle - 1
    }
    return low
  }
}
