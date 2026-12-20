import { Commands } from '@shared/commands/commands'
import type { AstaBridge } from '@shared/ipc/bridge'
import type { CommandBar } from '../commandBar/CommandBar'
import type { CommandContribution, CommandRegistry } from './CommandRegistry'

/**
 * "Open Recent File..." (Cmd+P): lists recently opened or saved files in the
 * command bar, and opens the one chosen in this window, in place of the
 * document. Main does the opening: it asks to save changes first, and focuses
 * the file's window instead if it is open in another one.
 */
export class RecentFileCommands implements CommandContribution {
  constructor(
    private readonly bridge: AstaBridge,
    private readonly commandBar: CommandBar
  ) {}

  register(commands: CommandRegistry): void {
    commands.register(Commands.quickOpen.id, () => this.pickAndOpen())
  }

  private async pickAndOpen(): Promise<void> {
    const files = await this.bridge.invoke('recent:list')
    const path = await this.commandBar.pick({
      placeholder: files.length > 0 ? 'Open a recent file' : 'No recent files',
      items: files.map((file) => ({ label: file.name, detail: file.folder, value: file.path }))
    })
    if (path !== undefined) await this.bridge.invoke('recent:open', path)
  }
}
