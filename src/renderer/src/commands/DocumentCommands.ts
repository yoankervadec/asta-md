import { Commands } from '@shared/commands/commands'
import type { DocumentSession } from '../document/DocumentSession'
import type { CommandContribution, CommandRegistry } from './CommandRegistry'

export class DocumentCommands implements CommandContribution {
  constructor(private readonly document: DocumentSession) {}

  register(commands: CommandRegistry): void {
    commands.register(Commands.save.id, () => this.document.save())
    commands.register(Commands.saveAs.id, () => this.document.save(true))
  }
}
