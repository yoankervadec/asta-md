import { Commands } from '@shared/commands/commands'
import type { EditorLanguage } from '../editor/EditorLanguage'
import type { DocumentFormatter } from '../format/DocumentFormatter'
import type { CommandContribution, CommandRegistry } from './CommandRegistry'

export class FormatCommands implements CommandContribution {
  constructor(
    private readonly formatter: DocumentFormatter,
    private readonly language: EditorLanguage
  ) {}

  register(commands: CommandRegistry): void {
    // Braces: the handler must not return the boolean. `false` would mean "not
    // handled" and let Shift+Option+F type its character.
    // The formatter knows Markdown only: elsewhere, it leaves the text alone.
    commands.register(Commands.formatDocument.id, () => {
      if (this.language.isMarkdown) this.formatter.format()
    })
  }
}
