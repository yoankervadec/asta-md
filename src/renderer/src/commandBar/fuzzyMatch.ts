export interface FuzzyMatch {
  readonly score: number
  /** Indices of the matched characters in the text, for highlighting. */
  readonly positions: readonly number[]
}

const SEPARATORS = new Set([' ', ':', '.', '-', '_', '/', '(', ')'])

function isWordStart(text: string, index: number): boolean {
  return index === 0 || SEPARATORS.has(text[index - 1])
}

/**
 * Matches `query` as a subsequence of `text`, ignoring case and spaces in the
 * query ("fsave" and "f save" both match "File: Save"). Returns null when some
 * character cannot be found.
 *
 * Each query character continues the current run if it can; otherwise it jumps to
 * the next word start holding that character (if the rest of the query still fits
 * after it), else takes its first occurrence. Scoring rewards word starts and
 * consecutive characters and penalises gaps, so "fs" ranks "File: Save" above
 * "Edit: Find Selection".
 */
export function fuzzyMatch(query: string, text: string): FuzzyMatch | null {
  const needle = query.toLowerCase().replace(/\s+/g, '')
  if (needle.length === 0) return { score: 0, positions: [] }
  const haystack = text.toLowerCase()

  const substring = substringMatch(needle, text, haystack)
  if (substring) return substring

  const positions: number[] = []
  let score = 0
  let from = 0
  for (let q = 0; q < needle.length; q++) {
    const char = needle[q]
    const first = haystack.indexOf(char, from)
    if (first < 0) return null

    // Continuing a run beats jumping to a word start.
    let index = first
    const previous = positions.at(-1)
    if (previous === undefined || first !== previous + 1) {
      for (let i = first; i < haystack.length; i++) {
        if (haystack[i] === char && isWordStart(text, i)) {
          // Only jump if the rest of the query still fits after it.
          if (fits(needle, q + 1, haystack, i + 1)) index = i
          break
        }
      }
    }

    if (isWordStart(text, index)) score += 8
    if (previous !== undefined && index === previous + 1) score += 5
    score += 1
    score -= Math.min(index - from, 10) * 0.2
    positions.push(index)
    from = index + 1
  }
  // Shorter texts first, among equal matches.
  score -= text.length * 0.01
  return { score, positions }
}

/**
 * The query typed as one piece ("wrap" in "Word Wrap"): the best kind of match.
 * Takes the first occurrence that starts a word, else the first occurrence.
 */
function substringMatch(needle: string, text: string, haystack: string): FuzzyMatch | null {
  let index = haystack.indexOf(needle)
  if (index < 0) return null
  for (let i = index; i >= 0; i = haystack.indexOf(needle, i + 1)) {
    if (isWordStart(text, i)) {
      index = i
      break
    }
  }
  const score = needle.length * 6 + (isWordStart(text, index) ? 8 : 0) - text.length * 0.01
  return { score, positions: Array.from({ length: needle.length }, (_, k) => index + k) }
}

/** Whether needle[q..] is a subsequence of haystack[from..]. */
function fits(needle: string, q: number, haystack: string, from: number): boolean {
  for (; q < needle.length; q++) {
    const index = haystack.indexOf(needle[q], from)
    if (index < 0) return false
    from = index + 1
  }
  return true
}
