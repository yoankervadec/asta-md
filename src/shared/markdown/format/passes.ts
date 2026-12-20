import type { ListItem } from '../MarkdownStructure'
import { MarkdownTable } from '../table/MarkdownTable'
import type { FormatDocument, FormatPass } from './FormatDocument'

/**
 * Headings: "#Title" becomes "# Title", extra spaces after the hashes go, and
 * every top-level heading gets a blank line before and after.
 */
export class HeadingPass implements FormatPass {
  readonly id = 'headings'

  run(document: FormatDocument): void {
    const { lines, roles, structure } = document

    // "#Title" is a paragraph to the parser; the user meant a heading.
    for (const line of structure.paragraphStarts) {
      if (/^ {0,3}#{1,6}[^\s#]/.test(lines[line])) {
        roles[line] = 'heading'
        lines[line] = normalizeAtx(lines[line])
        document.blankBefore.add(line)
        document.blankAfter.add(line)
      }
    }

    for (const heading of structure.headings) {
      if (heading.kind === 'atx') lines[heading.start] = normalizeAtx(lines[heading.start])
      document.blankBefore.add(heading.start)
      document.blankAfter.add(heading.end)
    }
  }
}

function normalizeAtx(line: string): string {
  const match = /^ {0,3}(#{1,6})[ \t]*(.*?)[ \t]*$/.exec(line)
  if (!match) return line
  const [, hashes, text] = match
  return text ? `${hashes} ${text}` : hashes
}

/**
 * Lists:
 * - bullets "*" and "+" become "-";
 * - ordered lists are renumbered from their first number;
 * - one space after each marker;
 * - nested items start at their parent's text column, and the lines inside an
 *   item (paragraphs, code, tables) move with it.
 */
export class ListPass implements FormatPass {
  readonly id = 'lists'

  run(document: FormatDocument): void {
    const { structure } = document
    const newContentColumn = new Map<ListItem, number>()

    for (const item of structure.listItems) {
      const marker = this.markerFor(item)
      if (!item.reindentable) {
        this.replaceMarker(document, item, marker)
        continue
      }
      const markerColumn = item.parent ? (newContentColumn.get(item.parent) ?? 0) : 0
      const spacing = item.spacesAfter <= 4 ? 1 : item.spacesAfter
      const text = document.lines[item.line].slice(item.contentColumn)
      document.lines[item.line] =
        ' '.repeat(markerColumn) + marker + (text ? ' '.repeat(spacing) + text : '')
      newContentColumn.set(item, markerColumn + marker.length + spacing)
    }

    // Lines inside an item move by as much as the item's text did.
    for (const [line, item] of this.ownersOfLines(document)) {
      if (structure.markerLines.has(line) || !item.reindentable) continue
      const delta = (newContentColumn.get(item) ?? item.contentColumn) - item.contentColumn
      if (delta !== 0 && document.lines[line].trim() !== '') {
        document.lines[line] = shiftLine(document.lines[line], delta)
      }
    }
  }

  private markerFor(item: ListItem): string {
    if (!item.list.ordered) return '-'
    const first = item.list.items[0]
    const start = Number.parseInt(first.marker, 10)
    return `${start + item.index}${item.marker.slice(-1)}`
  }

  /** For items that keep their layout: swap the marker if it keeps the same width. */
  private replaceMarker(document: FormatDocument, item: ListItem, marker: string): void {
    if (marker.length !== item.marker.length) return
    const text = document.lines[item.line]
    document.lines[item.line] =
      text.slice(0, item.markerColumn) + marker + text.slice(item.markerColumn + marker.length)
  }

  /** Each line inside a list, mapped to the innermost item containing it. */
  private ownersOfLines(document: FormatDocument): Map<number, ListItem> {
    const owners = new Map<number, ListItem>()
    // Parents come before children, so inner items overwrite outer ones.
    for (const item of document.structure.listItems) {
      for (let line = item.line; line <= item.endLine; line++) owners.set(line, item)
    }
    return owners
  }
}

/** Indents (delta > 0) or outdents (delta < 0) a line, removing only spaces. */
function shiftLine(line: string, delta: number): string {
  if (delta > 0) return ' '.repeat(delta) + line
  const spaces = /^ */.exec(line)?.[0].length ?? 0
  return line.slice(Math.min(spaces, -delta))
}

/** Tables: columns aligned, alignment markers kept, missing cells added. */
export class TablePass implements FormatPass {
  readonly id = 'tables'

  run(document: FormatDocument): void {
    for (const { start, end } of document.structure.tables) {
      const table = MarkdownTable.parse(document.lines.slice(start, end + 1))
      if (table) document.lines.splice(start, end - start + 1, ...table.render())
    }
  }
}

/**
 * Trailing spaces removed, except a two-space hard line break inside a paragraph
 * (normalized to exactly two spaces).
 */
export class TrailingWhitespacePass implements FormatPass {
  readonly id = 'trailingWhitespace'

  run(document: FormatDocument): void {
    const { lines, roles } = document
    for (let line = 0; line < lines.length; line++) {
      if (roles[line] === 'verbatim') continue
      const trimmed = lines[line].replace(/[ \t]+$/, '')
      if (trimmed === lines[line]) continue
      const hardBreak =
        roles[line] === 'text' &&
        / {2,}$/.test(lines[line]) &&
        this.continuesParagraph(document, line + 1)
      lines[line] = hardBreak ? `${trimmed}  ` : trimmed
    }
  }

  private continuesParagraph(document: FormatDocument, line: number): boolean {
    return (
      document.roles[line] === 'text' &&
      document.lines[line].trim() !== '' &&
      !document.structure.markerLines.has(line)
    )
  }
}

/**
 * Blank lines: never more than one in a row, none at the start, and the blank
 * lines other passes asked for (around headings). Changes line numbers, so it
 * runs after every pass that relies on the parsed structure.
 */
export class BlankLinePass implements FormatPass {
  readonly id = 'blankLines'

  run(document: FormatDocument): void {
    const lines: string[] = []
    const roles: typeof document.roles = []
    const lastIsBlank = (): boolean => roles[roles.length - 1] === 'blank'
    const addBlank = (): void => {
      if (lines.length > 0 && !lastIsBlank()) {
        lines.push('')
        roles.push('blank')
      }
    }

    document.lines.forEach((text, line) => {
      const role = document.roles[line]
      if (role === 'blank') return addBlank()
      if (document.blankBefore.has(line)) addBlank()
      lines.push(text)
      roles.push(role)
      if (document.blankAfter.has(line)) addBlank()
    })

    document.lines = lines
    document.roles = roles
  }
}

/** Exactly one newline at the end of the file (an empty file stays empty). */
export class FinalNewlinePass implements FormatPass {
  readonly id = 'finalNewline'

  run(document: FormatDocument): void {
    const { lines } = document
    while (lines.length > 0 && lines[lines.length - 1].trim() === '') lines.pop()
    if (lines.length > 0) lines.push('')
    document.roles = document.roles.slice(0, lines.length)
  }
}
