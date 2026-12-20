/*
 * Reads and writes single top-level keys of a document's YAML front matter:
 *
 *   ---
 *   env: lecture
 *   ---
 *
 * Only flat `key: value` lines are understood (no nesting, no multi-line values);
 * that is all Asta's own keys need, and everything else in the block is left
 * exactly as it is. Same block rule as MarkdownStructure: "---" on the first
 * line, up to the next "---" or "...".
 */

/** A replacement in the document, in character offsets (CodeMirror's shape). */
export interface TextChange {
  readonly from: number
  readonly to: number
  readonly insert: string
}

interface Line {
  readonly text: string
  readonly from: number
  /** Offset just after the line break (or the end of the text). */
  readonly next: number
}

interface Block {
  /** Lines between the opening and closing fences. */
  readonly body: readonly Line[]
  readonly open: Line
  readonly close: Line
}

/** Enough to hold any realistic front matter; the rest of the text is ignored. */
const SCAN_LIMIT = 20_000

function* linesOf(text: string): Generator<Line> {
  let from = 0
  while (from <= text.length) {
    const end = text.indexOf('\n', from)
    const stop = end < 0 ? text.length : end
    yield { text: text.slice(from, stop).replace(/\r$/, ''), from, next: end < 0 ? stop : end + 1 }
    if (end < 0) return
    from = end + 1
  }
}

function findBlock(text: string): Block | undefined {
  const lines = linesOf(text.length > SCAN_LIMIT ? text.slice(0, SCAN_LIMIT) : text)
  const open = lines.next().value
  if (!open || open.text.trimEnd() !== '---') return undefined
  const body: Line[] = []
  for (const line of lines) {
    const trimmed = line.text.trimEnd()
    if (trimmed === '---' || trimmed === '...') return { body, open, close: line }
    body.push(line)
  }
  return undefined
}

function keyPattern(key: string): RegExp {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`^${escaped}\\s*:(.*)$`)
}

/** A YAML scalar as written on one line: unquoted, comment removed. */
function scalar(raw: string): string {
  const value = raw.trim()
  const quoted = /^(["'])(.*)\1$/.exec(value)
  if (quoted) return quoted[2]
  return value.replace(/\s+#.*$/, '').trim()
}

/** A document cut in two: the YAML between the fences, and everything after them. */
export interface FrontMatterSplit {
  /** The YAML text, without fences; empty when there is no front matter. */
  readonly yaml: string
  /** The rest of the document. */
  readonly body: string
  /** Offset of the body in the document. */
  readonly bodyFrom: number
}

/** Separates the front matter (if the document has one) from the body. */
export function splitFrontMatter(text: string): FrontMatterSplit {
  const block = findBlock(text)
  if (!block) return { yaml: '', body: text, bodyFrom: 0 }
  const yaml = block.body.map((line) => line.text).join('\n')
  return { yaml, body: text.slice(block.close.next), bodyFrom: block.close.next }
}

/** The value of a top-level key, or undefined when absent or empty. */
export function readFrontMatterValue(text: string, key: string): string | undefined {
  const block = findBlock(text)
  if (!block) return undefined
  const pattern = keyPattern(key)
  for (const line of block.body) {
    const match = pattern.exec(line.text)
    if (match) return scalar(match[1]) || undefined
  }
  return undefined
}

/**
 * The change that sets `key` to `value`, or removes it when `value` is null.
 * Creates the front matter block when needed, and removes it when the key was its
 * only content. Returns undefined when nothing needs to change.
 */
export function setFrontMatterValue(
  text: string,
  key: string,
  value: string | null
): TextChange | undefined {
  const block = findBlock(text)
  const pattern = keyPattern(key)
  const existing = block?.body.find((line) => pattern.test(line.text))
  const newLine = value === null ? '' : `${key}: ${value}`

  if (existing) {
    if (value !== null) {
      if (existing.text === newLine) return undefined
      return { from: existing.from, to: existing.from + existing.text.length, insert: newLine }
    }
    const othersBlank = block!.body.every((l) => l === existing || l.text.trim() === '')
    if (othersBlank) {
      // The block held only this key: remove the block and the blank line after it.
      let to = block!.close.next
      const after = text.slice(to).match(/^\r?\n/)
      if (after) to += after[0].length
      return { from: 0, to, insert: '' }
    }
    return { from: existing.from, to: existing.next, insert: '' }
  }

  if (value === null) return undefined
  if (block) return { from: block.open.next, to: block.open.next, insert: `${newLine}\n` }
  const separator = text.length === 0 ? '' : '\n'
  return { from: 0, to: 0, insert: `---\n${newLine}\n---\n${separator}` }
}
