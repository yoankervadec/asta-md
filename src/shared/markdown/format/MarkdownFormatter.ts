import { FormatDocument, type FormatPass } from './FormatDocument'
import {
  BlankLinePass,
  FinalNewlinePass,
  HeadingPass,
  ListPass,
  TablePass,
  TrailingWhitespacePass
} from './passes'

/**
 * Formats a Markdown document: text in, text out. Code, math, raw HTML and front
 * matter are never changed.
 *
 * The work is split into passes, one per rule, run in order. To add a rule, write
 * a FormatPass and add it to `defaultPasses()`; passes that add or remove lines
 * must come after those that rely on the parsed structure.
 */
export class MarkdownFormatter {
  constructor(private readonly passes: readonly FormatPass[] = MarkdownFormatter.defaultPasses()) {}

  static defaultPasses(): FormatPass[] {
    return [
      new HeadingPass(),
      new ListPass(),
      new TablePass(),
      new TrailingWhitespacePass(),
      new BlankLinePass(),
      new FinalNewlinePass()
    ]
  }

  format(text: string): string {
    const eol = text.includes('\r\n') ? '\r\n' : '\n'
    const document = new FormatDocument(text.split(/\r?\n/))
    for (const pass of this.passes) pass.run(document)
    return document.lines.join(eol)
  }
}
