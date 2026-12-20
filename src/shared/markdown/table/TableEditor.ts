import { cellIndexAt, MarkdownTable, splitRow } from './MarkdownTable'

/** A position within a table's lines: line 0 is the table's first line. */
export interface TablePosition {
  readonly line: number
  readonly column: number
}

/** What an editing action produces: new lines for the table, and where the cursor goes. */
export interface TableEdit {
  /** Replace the table's lines with these (the result is always aligned). */
  readonly lines: readonly string[]
  /** The new selection, relative to the table's first line. */
  readonly selection: { readonly line: number; readonly from: number; readonly to: number }
}

/**
 * The table editing actions behind Tab, Shift+Tab and Enter. Each one realigns the
 * whole table and says where the cursor goes, so typing a table never involves
 * lining up pipes by hand:
 *
 * - Tab: next cell (its text selected); past the last cell, adds a row.
 * - Shift+Tab: previous cell.
 * - Enter: adds a row below and moves to its first cell; on an empty last row,
 *   removes that row and leaves the table (one blank line below it).
 *
 * Works on plain strings: the editor finds the table and applies the result.
 */
export class TableEditor {
  private constructor(
    private readonly table: MarkdownTable,
    /** 0 = header, 1..n = body rows. */
    private readonly row: number,
    private readonly column: number
  ) {}

  /** The editor for a table (its lines) with the cursor at `position`. */
  static at(lines: readonly string[], position: TablePosition): TableEditor | undefined {
    const table = MarkdownTable.parse(lines)
    if (!table) return undefined
    // The delimiter row (line 1) counts as the header row.
    const row = position.line <= 1 ? 0 : position.line - 1
    const column = cellIndexAt(lines[position.line], position.column)
    return new TableEditor(table, row, Math.min(column, table.columnCount - 1))
  }

  /**
   * Enter on a line such as "| Name | Age |" that is not yet a table: adds the
   * delimiter row and an empty row, and moves into it. Undefined for other lines.
   */
  static createFromHeader(line: string): TableEdit | undefined {
    const content = line.trim()
    if (!/^\|.*(?<!\\)\|/.test(content)) return undefined
    const cells = splitRow(content)
    if (cells.every((cell) => cell === '')) return undefined

    const indent = line.slice(0, line.length - line.trimStart().length)
    const table = MarkdownTable.fromHeader(cells, indent)
    return TableEditor.result(table, 1, 0)
  }

  nextCell(): TableEdit {
    const { table } = this
    let { row, column } = this
    if (column + 1 < table.columnCount) {
      column++
    } else {
      row++
      column = 0
      if (row >= table.rowCount) table.insertRow(row)
    }
    return TableEditor.result(table, row, column)
  }

  previousCell(): TableEdit {
    let { row, column } = this
    if (column > 0) {
      column--
    } else if (row > 0) {
      row--
      column = this.table.columnCount - 1
    }
    return TableEditor.result(this.table, row, column)
  }

  newRow(): TableEdit {
    const { table, row } = this
    const isLastRow = row === table.rowCount - 1
    if (row > 0 && isLastRow && table.isRowEmpty(row)) {
      table.removeRow(row)
      // A line right below a table is one more row, so leave a blank line between
      // the table and the cursor: what is typed next is ordinary text.
      const lines = [...table.render(), '', table.indent]
      const end = table.indent.length
      return { lines, selection: { line: lines.length - 1, from: end, to: end } }
    }
    table.insertRow(row + 1)
    return TableEditor.result(table, row + 1, 0)
  }

  private static result(table: MarkdownTable, row: number, column: number): TableEdit {
    const span = table.cellSpan(row, column)
    return {
      lines: table.render(),
      selection: { line: span.line, from: span.from, to: span.to }
    }
  }
}
