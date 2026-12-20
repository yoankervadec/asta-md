import { MarkdownStructure, type LineRole } from '../MarkdownStructure'

/**
 * The document being formatted: its lines, each line's role, and the structure
 * found by parsing the original text.
 *
 * Passes edit `lines` in place. Until the BlankLinePass runs, line indices stay
 * the same, so `structure` (which refers to original line indices) stays valid.
 */
export class FormatDocument {
  readonly structure: MarkdownStructure
  lines: string[]
  roles: LineRole[]
  /** Lines that must be preceded / followed by a blank line (see BlankLinePass). */
  readonly blankBefore = new Set<number>()
  readonly blankAfter = new Set<number>()

  constructor(lines: readonly string[]) {
    this.lines = [...lines]
    this.structure = MarkdownStructure.analyze(lines)
    this.roles = [...this.structure.roles]
  }
}

/** One formatting rule. Passes run in order; see MarkdownFormatter. */
export interface FormatPass {
  /** Stable name, for settings that turn rules off. */
  readonly id: string
  run(document: FormatDocument): void
}
