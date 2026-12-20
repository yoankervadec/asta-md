import { Commands } from '@shared/commands/commands'
import { isValidEnvironmentName } from '@shared/environments/environments'
import type { CommandBar } from '../commandBar/CommandBar'
import type { QuickPickItem } from '../commandBar/QuickPickSource'
import type { DocumentEnvironment } from '../environment/DocumentEnvironment'
import type { CommandContribution, CommandRegistry } from './CommandRegistry'

type Choice =
  | { readonly kind: 'set'; readonly name: string }
  | { readonly kind: 'create'; readonly name: string }
  | { readonly kind: 'clear' }

/**
 * "Change Environment...": picks an environment in the command bar and writes
 * it to the front matter. Typing a name that does not exist offers to create it.
 * (Opening an environment's files is done in main: see EnvironmentCommands there.)
 */
export class EnvironmentCommands implements CommandContribution {
  constructor(
    private readonly environment: DocumentEnvironment,
    private readonly commandBar: CommandBar
  ) {}

  register(commands: CommandRegistry): void {
    commands.register(Commands.changeEnvironment.id, () => this.change())
  }

  private async change(): Promise<void> {
    const names = await this.environment.list()
    const { name: current, source, folderDefault } = this.environment.current

    const items: QuickPickItem<Choice>[] = names.map((name) => ({
      label: name,
      detail: name === current ? 'current' : name === folderDefault ? 'folder default' : undefined,
      value: { kind: 'set', name }
    }))
    // Removing `env:` falls back to the folder default, if there is one.
    if (source === 'document') {
      items.push({
        label: folderDefault ? `Use folder default (${folderDefault})` : 'No environment',
        detail: 'remove from front matter',
        value: { kind: 'clear' }
      })
    }

    const choice = await this.commandBar.pick<Choice>({
      placeholder: names.length > 0 ? 'Environment for this document' : 'Name a new environment',
      items,
      create: (query) => {
        const name = query.trim()
        if (!isValidEnvironmentName(name) || names.includes(name)) return undefined
        return { label: name, detail: 'new environment', value: { kind: 'create', name } }
      }
    })
    if (!choice) return

    if (choice.kind === 'create') await this.environment.create(choice.name)
    this.environment.setInFrontMatter(choice.kind === 'clear' ? null : choice.name)
  }
}
