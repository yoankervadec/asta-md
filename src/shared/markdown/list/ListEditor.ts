import { MarkdownStructure, type ListItem } from '../MarkdownStructure'

/** A position within the given lines: line 0 is the first line. */
export interface ListPosition {
  readonly line: number
  readonly column: number
}

export interface ListEditorOptions {
  /** Indent with tabs (setting editor.insertSpaces off) rather than spaces. */
  readonly useTabs: boolean
}

/** What an action produces: new text for the item's lines, and where the cursor goes. */
export interface ListEdit {
  /** Replace lines start..end (inclusive, indices into the given lines) with `lines`. */
  readonly start: number
  readonly end: number
  readonly lines: readonly string[]
  /** The cursor's column on the first new line (the item's marker line). */
  readonly cursor: number
}

/** Markdown expands a tab to the next multiple of 4, whatever the editor's tab size. */
const TAB_STOP = 4

/** "[ ]" or "[x]" at the start of an item's text, with the space after it. */
const TASK_BOX = /^\[[ xX]\](?: |$)/

/**
 * The list editing actions behind Tab and Shift+Tab at the start of a list item
 * (in its marker, or right after it: "- |", "1. |", "- [ ] |"):
 *
 * - indent: the item and its children nest under the item above it, their marker
 *   at that item's text column (with tabs: one tab, or more if needed to get there);
 * - outdent: they move back to their parent's level, after the parent.
 *
 * An ordered item that changes list is renumbered: 1 when it starts a new list,
 * else one more than the item it now follows. The rest of the list keeps its
 * numbers (the formatter renumbers lists).
 *
 * Works on plain strings: the editor gives the lines of the list around the cursor
 * and applies the result.
 */
export class ListEditor {
  private constructor(
    private readonly lines: readonly string[],
    private readonly structure: MarkdownStructure,
    private readonly item: ListItem,
    private readonly column: number,
    private readonly options: ListEditorOptions
  ) {}

  /**
   * The editor for the item whose start holds the cursor, or undefined when the
   * cursor is elsewhere (Tab then keeps its usual meaning). Items with anything but
   * whitespace before their marker (in a blockquote, "- - a") are left alone.
   */
  static at(
    lines: readonly string[],
    position: ListPosition,
    options: ListEditorOptions
  ): ListEditor | undefined {
    const structure = MarkdownStructure.analyze(lines)
    const item = structure.listItems.findLast((candidate) => candidate.line === position.line)
    if (!item) return undefined

    const text = lines[item.line]
    if (!/^[ \t]*$/.test(text.slice(0, item.markerColumn))) return undefined
    if (position.column < item.markerColumn || position.column > contentStart(text, item)) {
      return undefined
    }
    return new ListEditor(lines, structure, item, position.column, options)
  }

  /** Tab. Undefined when the item cannot nest (it is the first of its list). */
  indent(): ListEdit | undefined {
    const { item } = this
    const sibling = item.list.items[item.index - 1]
    if (!sibling) return undefined

    const from = this.markerIndent(item)
    const to = this.contentIndent(sibling)
    const children = this.structure.listItems.filter((child) => child.parent === sibling)
    const marker = this.renumbered(children[children.length - 1])

    if (this.options.useTabs) {
      let tabs = '\t'
      while (widthOf(tabs + this.indentOf(item.line)) < to) tabs += '\t'
      return this.edit(marker, (line) => (isBlank(line) ? line : tabs + line))
    }
    return this.edit(marker, (line, delta) => reindent(line, to - from + delta))
  }

  /** Shift+Tab. Undefined when the item is not nested. */
  outdent(): ListEdit | undefined {
    const { item } = this
    const { parent } = item
    if (!parent) return undefined

    const width = this.markerIndent(item) - this.markerIndent(parent)
    if (width <= 0) return undefined
    const marker = this.renumbered(parent)

    if (this.options.useTabs) return this.edit(marker, (line) => removeIndent(line, width))
    return this.edit(marker, (line, delta) => reindent(line, delta - width))
  }

  /**
   * Builds the result: `shift` moves each line of the item, given how much more its
   * lines after the first must move when the marker changes width (spaces only).
   */
  private edit(marker: string, shift: (line: string, delta: number) => string): ListEdit {
    const { item, lines, column } = this
    const oldLine = lines[item.line]
    const widthChange = this.options.useTabs ? 0 : marker.length - item.marker.length

    const moved = shift(oldLine, 0)
    const markerStart = moved.length - (oldLine.length - item.markerColumn)
    const first =
      moved.slice(0, markerStart) + marker + moved.slice(markerStart + item.marker.length)
    const rest = lines
      .slice(item.line + 1, item.endLine + 1)
      .map((line) => shift(line, widthChange))

    // In the marker: stays at its start. After it: keeps its distance to the text.
    const toText = contentStart(oldLine, item) - column
    const contentEnd = markerStart + (contentStart(oldLine, item) - item.markerColumn)
    const cursor =
      column === item.markerColumn
        ? markerStart
        : Math.min(
            first.length,
            Math.max(markerStart, contentEnd + marker.length - item.marker.length - toText)
          )

    return { start: item.line, end: item.endLine, lines: [first, ...rest], cursor }
  }

  /**
   * The item's marker once it follows `previous` in a list: bullets keep theirs;
   * an ordered item continues `previous`'s numbering, or starts again at 1.
   */
  private renumbered(previous: ListItem | undefined): string {
    const { marker, list } = this.item
    if (!list.ordered) return marker
    const delimiter = marker.slice(-1)
    const continues = previous?.list.ordered && previous.marker.endsWith(delimiter)
    const number = continues ? Number.parseInt(previous.marker, 10) + 1 : 1
    return `${number}${delimiter}`
  }

  /** The column where an item's marker is drawn. */
  private markerIndent(item: ListItem): number {
    return widthOf(this.lines[item.line].slice(0, item.markerColumn))
  }

  /** The column where an item's text is drawn (past the end of an empty "-"). */
  private contentIndent(item: ListItem): number {
    const text = this.lines[item.line]
    return (
      widthOf(text.slice(0, item.contentColumn)) + Math.max(0, item.contentColumn - text.length)
    )
  }

  private indentOf(line: number): string {
    return leadingWhitespace(this.lines[line])
  }
}

/** Where an item's text starts: after the marker and its spaces, and a task box. */
function contentStart(text: string, item: ListItem): number {
  const task = TASK_BOX.exec(text.slice(item.contentColumn))?.[0].length ?? 0
  return item.contentColumn + task
}

/** The columns `text` occupies, tabs expanded. */
function widthOf(text: string): number {
  let width = 0
  for (const char of text) width = char === '\t' ? width + TAB_STOP - (width % TAB_STOP) : width + 1
  return width
}

function leadingWhitespace(line: string): string {
  return /^[ \t]*/.exec(line)?.[0] ?? ''
}

function isBlank(line: string): boolean {
  return line.trim() === ''
}

/** Spaces: the line's indentation, widened or narrowed by `delta`, as spaces. */
function reindent(line: string, delta: number): string {
  if (isBlank(line)) return line
  const indent = leadingWhitespace(line)
  return ' '.repeat(Math.max(0, widthOf(indent) + delta)) + line.slice(indent.length)
}

/** Tabs: removes `width` columns of indentation, keeping any tab as is when possible. */
function removeIndent(line: string, width: number): string {
  if (isBlank(line)) return line
  let removed = 0
  let index = 0
  while (index < line.length && removed < width && /[ \t]/.test(line[index])) {
    removed = line[index] === '\t' ? removed + TAB_STOP - (removed % TAB_STOP) : removed + 1
    index++
  }
  // A tab that went past `width` leaves the difference as spaces.
  return ' '.repeat(removed - Math.min(removed, width)) + line.slice(index)
}
