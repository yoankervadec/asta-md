/** Replace `before.slice(from, to)` with `insert`. Offsets refer to the original text. */
export interface TextEdit {
  readonly from: number
  readonly to: number
  readonly insert: string
}

/**
 * The smallest practical set of edits that turns `before` into `after`.
 *
 * The formatter produces a whole new text; applying it as these edits instead of
 * one big replacement keeps the cursor, folds and scroll position where they were,
 * because untouched text is never replaced.
 *
 * Lines are matched with a whitespace-insensitive key, so a line whose indentation
 * or padding changed is edited in place rather than deleted and re-inserted.
 */
export function diffText(before: string, after: string): TextEdit[] {
  if (before === after) return []
  const a = splitLines(before)
  const b = splitLines(after)
  const offsets = lineOffsets(a)
  const pairs = matchLines(a.map(lineKey), b.map(lineKey))

  const edits: TextEdit[] = []
  const push = (from: number, to: number, insert: string): void => {
    const edit = trimEdit(before, from, to, insert)
    if (edit) edits.push(edit)
  }

  let ai = 0
  let bi = 0
  for (const [i, j] of [...pairs, [a.length, b.length] as const]) {
    // Unmatched lines between two matches: one replacement.
    if (i > ai || j > bi) push(offsets[ai], offsets[i], b.slice(bi, j).join(''))
    // Matched lines that differ only in whitespace: edit within the line.
    if (i < a.length && a[i] !== b[j]) push(offsets[i], offsets[i + 1], b[j])
    ai = i + 1
    bi = j + 1
  }
  return edits
}

/** Applies edits (sorted, non-overlapping, original offsets). Mostly for tests. */
export function applyEdits(text: string, edits: readonly TextEdit[]): string {
  let result = ''
  let position = 0
  for (const edit of edits) {
    result += text.slice(position, edit.from) + edit.insert
    position = edit.to
  }
  return result + text.slice(position)
}

/** Lines with their line endings, so that joining them gives back the text. */
function splitLines(text: string): string[] {
  return text.match(/[^\n]*\n|[^\n]+$/g) ?? []
}

function lineOffsets(lines: readonly string[]): number[] {
  const offsets = [0]
  for (const line of lines) offsets.push(offsets[offsets.length - 1] + line.length)
  return offsets
}

function lineKey(line: string): string {
  return line.replace(/\s+/g, '')
}

/** Shrinks an edit to the part that actually changes. */
function trimEdit(text: string, from: number, to: number, insert: string): TextEdit | undefined {
  const old = text.slice(from, to)
  if (old === insert) return undefined
  let start = 0
  const max = Math.min(old.length, insert.length)
  while (start < max && old[start] === insert[start]) start++
  let end = 0
  while (end < max - start && old[old.length - 1 - end] === insert[insert.length - 1 - end]) {
    end++
  }
  return {
    from: from + start,
    to: to - end,
    insert: insert.slice(start, insert.length - end)
  }
}

/** Beyond this many differences, matching gives up and edits the changed span whole. */
const MAX_DIFFERENCES = 1000

/** Index pairs [i, j] of matching lines, in order (a longest common subsequence). */
function matchLines(a: readonly string[], b: readonly string[]): [number, number][] {
  let start = 0
  while (start < a.length && start < b.length && a[start] === b[start]) start++
  let endA = a.length
  let endB = b.length
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--
    endB--
  }

  const pairs: [number, number][] = []
  for (let i = 0; i < start; i++) pairs.push([i, i])
  const middle = myers(a.slice(start, endA), b.slice(start, endB)) ?? []
  for (const [i, j] of middle) pairs.push([i + start, j + start])
  for (let k = 0; endA + k < a.length; k++) pairs.push([endA + k, endB + k])
  return pairs
}

/**
 * Myers' O(ND) difference algorithm ("An O(ND) Difference Algorithm and Its
 * Variations", 1986). `v[k]` is the furthest x reached on diagonal k = x - y; the
 * trace keeps each step's `v` so the path can be walked back to find the matches.
 */
function myers(a: readonly string[], b: readonly string[]): [number, number][] | undefined {
  const n = a.length
  const m = b.length
  const max = n + m
  const offset = max + 1
  const v = new Int32Array(2 * max + 3)
  const trace: Int32Array[] = []

  for (let d = 0; d <= max; d++) {
    if (d > MAX_DIFFERENCES) return undefined
    // Only diagonals -d-1..d+1 can be read while backtracking from step d.
    trace.push(v.slice(offset - d - 1, offset + d + 2))
    for (let k = -d; k <= d; k += 2) {
      const down = k === -d || (k !== d && v[offset + k - 1] < v[offset + k + 1])
      let x = down ? v[offset + k + 1] : v[offset + k - 1] + 1
      let y = x - k
      while (x < n && y < m && a[x] === b[y]) {
        x++
        y++
      }
      v[offset + k] = x
      if (x >= n && y >= m) return backtrack(trace, n, m)
    }
  }
  return undefined
}

function backtrack(trace: readonly Int32Array[], n: number, m: number): [number, number][] {
  const pairs: [number, number][] = []
  let x = n
  let y = m
  for (let d = trace.length - 1; d >= 0; d--) {
    const v = trace[d]
    const at = (k: number): number => v[k + d + 1]
    const k = x - y
    const prevK = k === -d || (k !== d && at(k - 1) < at(k + 1)) ? k + 1 : k - 1
    const prevX = at(prevK)
    const prevY = prevX - prevK
    while (x > prevX && y > prevY) {
      x--
      y--
      pairs.push([x, y])
    }
    x = prevX
    y = prevY
  }
  return pairs.reverse()
}
