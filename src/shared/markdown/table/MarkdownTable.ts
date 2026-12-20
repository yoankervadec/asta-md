import { displayWidth } from '../../text/displayWidth'

export type ColumnAlignment = 'none' | 'left' | 'center' | 'right'

/** A cell's text span within a rendered line, in columns. */
export interface CellSpan {
  /** Line index within the rendered table (0 = header, 1 = delimiter row, 2+ = body). */
  readonly line: number
  readonly from: number
  readonly to: number
}

const MIN_COLUMN_WIDTH = 3
const DELIMITER_CELL = /^:?-+:?$/

/**
 * A GitHub-flavoured Markdown table, as a grid of cell texts.
 *
 * Rows are numbered the way the user sees them: row 0 is the header, rows 1..n
 * the body. The delimiter row ("| --- | :-: |") is not a row; it is the
 * `alignments`.
 *
 * The table is mutable: editing operations (add a row, remove a row) change it,
 * then `render()` produces the aligned text.
 */
export class MarkdownTable {
  private constructor(
    /** Leading whitespace, kept so tables inside list items stay inside them. */
    readonly indent: string,
    private readonly alignments: ColumnAlignment[],
    private readonly rows: string[][]
  ) {}

  /** Parses table lines (header, delimiter, body rows). Undefined if not a table. */
  static parse(lines: readonly string[]): MarkdownTable | undefined {
    if (lines.length < 2) return undefined
    const delimiter = splitRow(lines[1].trim())
    if (!delimiter.every((cell) => DELIMITER_CELL.test(cell))) return undefined

    const indent = /^\s*/.exec(lines[0])?.[0] ?? ''
    const rows = [lines[0], ...lines.slice(2)].map((line) => splitRow(line.trim()))
    return new MarkdownTable(indent, delimiter.map(alignmentOf), rows)
  }

  /** A new table with the given header cells and one empty body row. */
  static fromHeader(cells: readonly string[], indent = ''): MarkdownTable {
    const table = new MarkdownTable(
      indent,
      cells.map(() => 'none'),
      [[...cells]]
    )
    table.insertRow(1)
    return table
  }

  get columnCount(): number {
    return Math.max(this.alignments.length, ...this.rows.map((row) => row.length))
  }

  /** Header plus body rows. */
  get rowCount(): number {
    return this.rows.length
  }

  cell(row: number, column: number): string {
    return this.rows[row]?.[column] ?? ''
  }

  isRowEmpty(row: number): boolean {
    return this.rows[row].every((cell) => cell === '')
  }

  /** Inserts an empty body row so that it becomes row `row` (1 = first body row). */
  insertRow(row: number): void {
    this.rows.splice(Math.max(1, row), 0, [])
  }

  /** Removes a body row (the header cannot be removed). */
  removeRow(row: number): void {
    if (row >= 1) this.rows.splice(row, 1)
  }

  /** The aligned table, one string per line, with the indent. */
  render(): string[] {
    const widths = this.columnWidths()
    const line = (cells: string[]): string => `${this.indent}| ${cells.join(' | ')} |`

    const [header, ...body] = this.rows.map((_, row) =>
      widths.map((width, column) => pad(this.cell(row, column), width, this.alignment(column)))
    )
    const delimiter = widths.map((width, column) => delimiterCell(width, this.alignment(column)))
    return [line(header), line(delimiter), ...body.map(line)]
  }

  /** Where a cell's text sits in the output of `render()`, in character offsets. */
  cellSpan(row: number, column: number): CellSpan {
    const widths = this.columnWidths()
    let from = this.indent.length + 2
    for (let c = 0; c < column; c++) {
      from += pad(this.cell(row, c), widths[c], this.alignment(c)).length + 3
    }
    const text = this.cell(row, column)
    from += leadingSpace(widths[column] - displayWidth(text), this.alignment(column))
    return { line: row === 0 ? 0 : row + 1, from, to: from + text.length }
  }

  private alignment(column: number): ColumnAlignment {
    return this.alignments[column] ?? 'none'
  }

  private columnWidths(): number[] {
    return Array.from({ length: this.columnCount }, (_, column) =>
      Math.max(MIN_COLUMN_WIDTH, ...this.rows.map((_, row) => displayWidth(this.cell(row, column))))
    )
  }
}

/**
 * Which cell a text column falls in, for a raw (possibly unaligned) table line:
 * the number of cell separators before it.
 */
export function cellIndexAt(line: string, column: number): number {
  const content = line.trimStart()
  const start = line.length - content.length
  const before = content.slice(0, Math.max(0, column - start))
  const separators = before.match(UNESCAPED_PIPE)?.length ?? 0
  return content.startsWith('|') ? Math.max(0, separators - 1) : separators
}

/** Splits a trimmed row into trimmed cells, honouring `\|` escapes. */
export function splitRow(row: string): string[] {
  let content = row
  if (content.startsWith('|')) content = content.slice(1)
  if (content.endsWith('|') && !content.endsWith('\\|')) content = content.slice(0, -1)
  return content.split(UNESCAPED_PIPE).map((cell) => cell.trim())
}

/** A `|` not preceded by a backslash. */
const UNESCAPED_PIPE = /(?<!\\)\|/g

function alignmentOf(cell: string): ColumnAlignment {
  const left = cell.startsWith(':')
  const right = cell.endsWith(':')
  if (left && right) return 'center'
  if (left) return 'left'
  if (right) return 'right'
  return 'none'
}

function pad(text: string, width: number, alignment: ColumnAlignment): string {
  const free = width - displayWidth(text)
  const lead = leadingSpace(free, alignment)
  return ' '.repeat(lead) + text + ' '.repeat(free - lead)
}

/** Spaces before a cell's text, given the free space in its column. */
function leadingSpace(free: number, alignment: ColumnAlignment): number {
  if (alignment === 'right') return free
  if (alignment === 'center') return Math.floor(free / 2)
  return 0
}

function delimiterCell(width: number, alignment: ColumnAlignment): string {
  switch (alignment) {
    case 'left':
      return ':' + '-'.repeat(width - 1)
    case 'center':
      return ':' + '-'.repeat(width - 2) + ':'
    case 'right':
      return '-'.repeat(width - 1) + ':'
    default:
      return '-'.repeat(width)
  }
}
