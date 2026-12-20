import { Commands } from '@shared/commands/commands'
import type { DocumentFormatter } from '../format/DocumentFormatter'
import type { CommandContribution, CommandRegistry } from './CommandRegistry'

export class FormatCommands implements CommandContribution {
  constructor(private readonly formatter: DocumentFormatter) {}

  register(commands: CommandRegistry): void {
    // Braces: the handler must not return the boolean. `false` would mean "not
    // handled" and let Shift+Option+F type its character.
    commands.register(Commands.formatDocument.id, () => {
      this.formatter.format()
    })
  }
}
