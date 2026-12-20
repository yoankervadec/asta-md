/** One `<Name a="b" />` or `<Name a="b">children</Name>` in a text. Offsets are in that text. */
export interface ComponentCall {
  readonly name: string
  /** The whole call, closing tag included. */
  readonly from: number
  readonly to: number
  /** The name in the opening tag, where diagnostics point. */
  readonly nameFrom: number
  readonly nameTo: number
  readonly attributes: readonly ComponentAttribute[]
  /** What is between the tags; undefined for a self-closing call. */
  readonly children?: { readonly from: number; readonly to: number; readonly text: string }
  /** Alone on its line(s): its output stands as a block, not inside a paragraph. */
  readonly block: boolean
}

export interface ComponentAttribute {
  readonly name: string
  /** Unquoted; "true" for a bare attribute (`<Note compact />`). */
  readonly value: string
  readonly from: number
  readonly to: number
}
