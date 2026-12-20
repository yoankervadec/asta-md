import { ensureSyntaxTree, syntaxTree } from '@codemirror/language'
import type { EditorState } from '@codemirror/state'

/*
 * Counting the words a reader reads: the prose of a Markdown document, without
 * its front matter, code, raw HTML, link destinations or list numbers.
 */

/** A word: letters and digits, with inner apostrophes and hyphens ("l'été", "well-known"). */
const WORD = /[\p{L}\p{N}]+(?:['\u2019-][\p{L}\p{N}]+)*/gu

/**
 * Nodes whose text is not prose. Marks (#, *, >) hold no letters and need no
 * care. An HTML block keeps the text between its tags.
 */
const NOT_PROSE = new Set([
  'FrontMatter',
  'FencedCode',
  'CodeBlock',
  'InlineCode',
  'HTMLBlock',
  'HTMLTag',
  'CommentBlock',
  'Comment',
  'ProcessingInstruction',
  'ProcessingInstructionBlock',
  'URL',
  'LinkTitle',
  'LinkLabel',
  'LinkReference',
  'Autolink',
  'ListMark'
])

/** Words read per minute, for the reading time (French and English alike). */
const WORDS_PER_MINUTE = 230

/** How long the parser may work to reach the end of what is counted. */
const PARSE_TIMEOUT_MS = 100

export interface ProseCount {
  readonly words: number
  /** Characters of the prose, spaces included, line breaks not. */
  readonly characters: number
}

export function countWords(text: string): number {
  return text.match(WORD)?.length ?? 0
}

/** The prose of `from`-`to` (the whole document by default), counted. */
export function countProse(state: EditorState, from = 0, to = state.doc.length): ProseCount {
  const tree = ensureSyntaxTree(state, to, PARSE_TIMEOUT_MS) ?? syntaxTree(state)
  let prose = ''
  let pos = from
  tree.iterate({
    from,
    to,
    enter: (node) => {
      if (!NOT_PROSE.has(node.name)) return undefined
      const start = Math.max(node.from, from)
      if (start > pos) prose += state.sliceDoc(pos, start)
      const end = Math.min(node.to, to)
      // Spaces, so the words on each side stay apart.
      prose += node.name === 'HTMLBlock' ? ` ${withoutTags(state.sliceDoc(start, end))} ` : ' '
      pos = Math.max(pos, end)
      return false
    }
  })
  if (pos < to) prose += state.sliceDoc(pos, to)
  return { words: countWords(prose), characters: prose.replace(/\n/g, '').trim().length }
}

function withoutTags(html: string): string {
  return html.replace(/<!--[^]*?-->|<[^>]*>/g, ' ')
}

/** Minutes to read `words`, rounded up; 0 for no words. */
export function readingMinutes(words: number): number {
  return Math.ceil(words / WORDS_PER_MINUTE)
}

/** "2,092 words, 12,345 characters, 10 min read". */
export function describeCount({ words, characters }: ProseCount): string {
  const plural = (count: number, word: string): string =>
    `${count.toLocaleString()} ${word}${count === 1 ? '' : 's'}`
  const minutes = readingMinutes(words)
  const reading = minutes > 0 ? `, ${minutes.toLocaleString()} min read` : ''
  return `${plural(words, 'word')}, ${plural(characters, 'character')}${reading}`
}
