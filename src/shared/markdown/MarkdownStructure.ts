import type { SyntaxNodeRef } from '@lezer/common'
import { markdownParser } from './parser'

/**
 * What a line is, as far as formatting is concerned.
 * - verbatim: code, math, raw HTML, front matter. Never changed.
 * - heading: a top-level heading (ATX or setext).
 * - table: a row of a table (outside blockquotes).
 * - blank: empty or whitespace only.
 * - text: everything else (paragraphs, list items, quotes, rules...).
 */
export type LineRole = 'verbatim' | 'heading' | 'table' | 'blank' | 'text'

/** An inclusive range of line indices. */
export interface LineRange {
  readonly start: number
  readonly end: number
}

export interface Heading extends LineRange {
  readonly kind: 'atx' | 'setext'
}

export interface List {
  readonly ordered: boolean
  readonly items: ListItem[]
}

export interface ListItem {
  readonly list: List
  readonly parent: ListItem | undefined
  /** Position in its list, from 0. */
  readonly index: number
  /** The line of the marker, and the item's last line (inclusive). */
  readonly line: number
  readonly endLine: number
  /** "-", "*", "+", "1.", "2)"... and where it is on its line. */
  readonly marker: string
  readonly markerColumn: number
  /** Spaces between the marker and the text (1 for an empty item). */
  readonly spacesAfter: number
  /** The column where the item's text starts; continuation lines align to it. */
  readonly contentColumn: number
  /**
   * False when the item cannot safely be re-indented: inside a blockquote, on
   * the same line as its parent ("- - a"), or using tabs.
   */
  readonly reindentable: boolean
}

/** Nodes whose text is never changed. */
const VERBATIM_NODES = new Set([
  'FencedCode',
  'CodeBlock',
  'HTMLBlock',
  'CommentBlock',
  'ProcessingInstructionBlock'
])

const HEADING_NODE = /^(ATX|Setext)Heading[1-6]$/

/**
 * The block structure of a Markdown document, by line: one parse with the same
 * parser as the editor, then a few things the parser does not know about (front
 * matter, $$ math blocks) marked as verbatim.
 *
 * It describes the text it was given; it is not updated when lines change.
 */
export class MarkdownStructure {
  readonly roles: LineRole[]
  readonly headings: Heading[] = []
  readonly tables: LineRange[] = []
  readonly lists: List[] = []
  /** Every list item, parents before their children. */
  readonly listItems: ListItem[] = []
  /** Lines that start a list item. */
  readonly markerLines = new Set<number>()
  /** First lines of top-level paragraphs. */
  readonly paragraphStarts = new Set<number>()

  private readonly verbatim: boolean[]
  private readonly lineStarts: number[] = []

  private constructor(private readonly lines: readonly string[]) {
    this.verbatim = lines.map(() => false)
    let offset = 0
    for (const line of lines) {
      this.lineStarts.push(offset)
      offset += line.length + 1
    }

    this.walkTree()
    this.markFrontMatter()
    this.markMathBlocks()
    this.dropStructuresInVerbatim()
    this.roles = this.assignRoles()
  }

  static analyze(lines: readonly string[]): MarkdownStructure {
    return new MarkdownStructure(lines)
  }

  isVerbatim(line: number): boolean {
    return this.verbatim[line]
  }

  private walkTree(): void {
    const tree = markdownParser.parse(this.lines.join('\n'))
    const openLists: List[] = []
    const openItems: ListItem[] = []
    let quoteDepth = 0

    tree.iterate({
      enter: (node) => {
        if (VERBATIM_NODES.has(node.name)) {
          this.markVerbatim(this.lineOf(node.from), this.endLineOf(node))
          return false
        }
        switch (node.name) {
          case 'Blockquote':
            quoteDepth++
            return true
          case 'BulletList':
          case 'OrderedList': {
            const list: List = { ordered: node.name === 'OrderedList', items: [] }
            openLists.push(list)
            this.lists.push(list)
            return true
          }
          case 'ListItem':
            openItems.push(this.listItem(node, openLists, openItems, quoteDepth))
            return true
          case 'Table':
            if (quoteDepth === 0) {
              this.tables.push({ start: this.lineOf(node.from), end: this.endLineOf(node) })
            }
            return false
          case 'Paragraph':
            if (node.node.parent?.name === 'Document') {
              this.paragraphStarts.add(this.lineOf(node.from))
            }
            return false
        }
        if (HEADING_NODE.test(node.name)) {
          if (node.node.parent?.name === 'Document') {
            this.headings.push({
              start: this.lineOf(node.from),
              end: this.endLineOf(node),
              kind: node.name.startsWith('ATX') ? 'atx' : 'setext'
            })
          }
          return false
        }
        return true
      },
      leave: (node) => {
        if (node.name === 'Blockquote') quoteDepth--
        else if (node.name === 'BulletList' || node.name === 'OrderedList') openLists.pop()
        else if (node.name === 'ListItem') openItems.pop()
      }
    })
  }

  private listItem(
    node: SyntaxNodeRef,
    openLists: readonly List[],
    openItems: readonly ListItem[],
    quoteDepth: number
  ): ListItem {
    const list = openLists[openLists.length - 1]
    const parent = openItems[openItems.length - 1]
    const mark = node.node.getChild('ListMark')
    const line = this.lineOf(node.from)
    const text = this.lines[line]

    const markerFrom = (mark?.from ?? node.from) - this.lineStarts[line]
    const markerTo = (mark?.to ?? node.from) - this.lineStarts[line]
    const after = text.slice(markerTo)
    const spaces = /^ */.exec(after)?.[0].length ?? 0
    const empty = after.trim() === ''
    const spacesAfter = empty ? 1 : spaces

    const item: ListItem = {
      list,
      parent,
      index: list.items.length,
      line,
      endLine: this.endLineOf(node),
      marker: text.slice(markerFrom, markerTo),
      markerColumn: markerFrom,
      spacesAfter,
      contentColumn: markerTo + spacesAfter,
      reindentable:
        quoteDepth === 0 &&
        !after.startsWith('\t') &&
        !/\t/.test(text.slice(0, markerFrom)) &&
        (parent === undefined || (parent.reindentable && parent.line !== line))
    }
    list.items.push(item)
    this.listItems.push(item)
    this.markerLines.add(line)
    return item
  }

  /** YAML front matter: "---" on the first line, up to the next "---" or "...". */
  private markFrontMatter(): void {
    if (this.lines[0]?.trimEnd() !== '---') return
    for (let line = 1; line < this.lines.length; line++) {
      const text = this.lines[line].trimEnd()
      if (text === '---' || text === '...') return this.markVerbatim(0, line)
    }
  }

  /** Display math: from a line starting with "$$" to a line ending with "$$". */
  private markMathBlocks(): void {
    for (let line = 0; line < this.lines.length; line++) {
      if (this.verbatim[line]) continue
      const text = this.lines[line].trim()
      if (!text.startsWith('$$')) continue
      let end = line
      if (!(text.length > 2 && text.slice(2).includes('$$'))) {
        end = this.lines.length - 1
        for (let next = line + 1; next < this.lines.length; next++) {
          if (this.lines[next].trimEnd().endsWith('$$')) {
            end = next
            break
          }
        }
      }
      this.markVerbatim(line, end)
      line = end
    }
  }

  /** The parser saw front matter and math as ordinary Markdown; forget what it found there. */
  private dropStructuresInVerbatim(): void {
    const keep = <T extends LineRange>(ranges: T[]): T[] =>
      ranges.filter((range) => !this.verbatim[range.start])
    this.headings.splice(0, Infinity, ...keep(this.headings))
    this.tables.splice(0, Infinity, ...keep(this.tables))
    for (const line of this.paragraphStarts) {
      if (this.verbatim[line]) this.paragraphStarts.delete(line)
    }
    const dropped = this.listItems.filter((item) => this.verbatim[item.line])
    if (dropped.length === 0) return
    const kept = (item: ListItem): boolean => !dropped.includes(item)
    this.listItems.splice(0, Infinity, ...this.listItems.filter(kept))
    for (const list of this.lists) list.items.splice(0, Infinity, ...list.items.filter(kept))
    for (const item of dropped) this.markerLines.delete(item.line)
  }

  private assignRoles(): LineRole[] {
    const roles = this.lines.map((text, line): LineRole => {
      if (this.verbatim[line]) return 'verbatim'
      return text.trim() === '' ? 'blank' : 'text'
    })
    for (const { start, end } of this.tables) roles.fill('table', start, end + 1)
    for (const { start, end } of this.headings) roles.fill('heading', start, end + 1)
    return roles
  }

  private markVerbatim(start: number, end: number): void {
    this.verbatim.fill(true, start, end + 1)
  }

  private lineOf(offset: number): number {
    let low = 0
    let high = this.lineStarts.length - 1
    while (low < high) {
      const middle = (low + high + 1) >> 1
      if (this.lineStarts[middle] <= offset) low = middle
      else high = middle - 1
    }
    return low
  }

  /** The line holding a node's last character. */
  private endLineOf(node: SyntaxNodeRef): number {
    return this.lineOf(Math.max(node.from, node.to - 1))
  }
}
