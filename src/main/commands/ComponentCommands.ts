import { shell } from 'electron'
import { mkdir } from 'node:fs/promises'
import { Commands } from '@shared/commands/commands'
import type { ComponentFolder } from '../components/ComponentFolder'
import type { CommandContribution, CommandService } from './CommandService'

/**
 * Components that need the file system. "Go to Component..." lives in the
 * renderer (it reads the cursor) and opens the file through `components:open`.
 */
export class ComponentCommands implements CommandContribution {
  constructor(private readonly globalComponents: ComponentFolder) {}

  register(commands: CommandService): void {
    commands.register(Commands.revealComponentsFolder.id, async () => {
      const directory = this.globalComponents.directory
      await mkdir(directory, { recursive: true })
      await shell.openPath(directory)
    })
  }
}
