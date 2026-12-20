/** One row of the command bar. */
export interface CommandBarItem {
  /** Unique within one list. */
  readonly key: string
  readonly label: string
  /** Characters of `label` matched by the query, for highlighting. */
  readonly matches: readonly number[]
  /** Length of a faded prefix of `label` ("File: " in "File: Save"). */
  readonly prefixLength: number
  /** Shown on the right: a shortcut, or a short note. */
  readonly hint?: string
  /** Nesting depth, shown as an indent (headings in Go to Heading). */
  readonly indent?: number
}

/**
 * What the command bar is listing: commands, or the choices of a quick pick.
 * The bar is one input and one list; a source decides what fills the list and
 * what choosing a row does.
 */
export interface CommandBarSource {
  readonly placeholder: string
  /** The row to highlight when the bar opens (before anything is typed). */
  readonly initialKey?: string
  search(query: string): CommandBarItem[]
  /** A row was chosen. The bar is already closed. */
  accept(item: CommandBarItem): void | Promise<void>
  /** The bar closed without a choice. */
  cancel(): void
}
