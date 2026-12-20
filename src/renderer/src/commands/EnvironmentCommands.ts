import { Commands } from '@shared/commands/commands'
import { isValidEnvironmentName } from '@shared/environments/environments'
import type { CommandBar } from '../commandBar/CommandBar'
import type { QuickPickItem } from '../commandBar/QuickPickSource'
import type { DocumentSession } from '../document/DocumentSession'
import type { DocumentEnvironment } from '../environment/DocumentEnvironment'
import type { CommandContribution, CommandRegistry } from './CommandRegistry'

type Choice =
  | { readonly kind: 'set'; readonly name: string }
  | { readonly kind: 'create'; readonly name: string }
  | { readonly kind: 'clear' }

interface PickOptions {
  readonly placeholder: string
  /** Detail shown next to an environment's name ("current"...). */
  readonly detailOf: (name: string) => string | undefined
  /** The extra "no environment" row, when it applies. */
  readonly clear?: { readonly label: string; readonly detail: string }
}

/**
 * Choosing environments in the command bar:
 * - "Change Environment..." writes the document's front matter (`env:`);
 * - "Set Folder Environment..." writes the `.asta.json` of the document's folder.
 * Both offer to create an environment when the typed name does not exist.
 * (Opening an environment's files is done in main: see EnvironmentCommands there.)
 */
export class EnvironmentCommands implements CommandContribution {
  constructor(
    private readonly environment: DocumentEnvironment,
    private readonly document: DocumentSession,
    private readonly commandBar: CommandBar
  ) {}

  register(commands: CommandRegistry): void {
    commands.register(Commands.changeEnvironment.id, () => this.changeForDocument())
    commands.register(Commands.setFolderEnvironment.id, () => this.changeForFolder())
  }

  private async changeForDocument(): Promise<void> {
    const { name: current, source, folderDefault } = this.environment.current
    const name = await this.pick({
      placeholder: 'Environment for this document',
      detailOf: (name) =>
        name === current ? 'current' : name === folderDefault ? 'folder default' : undefined,
      // Removing `env:` falls back to the folder default, if there is one.
      clear:
        source === 'document'
          ? {
              label: folderDefault ? `Use folder default (${folderDefault})` : 'No environment',
              detail: 'remove from front matter'
            }
          : undefined
    })
    if (name !== undefined) this.environment.setInFrontMatter(name)
  }

  private async changeForFolder(): Promise<void> {
    // The folder is where the file is: a new document has to be saved first.
    let filePath = this.document.current.filePath
    if (!filePath) {
      const result = await this.document.save()
      if (result.status !== 'saved') return
      filePath = result.filePath
    }
    const folder = folderNameOf(filePath)
    const { folderDefault } = this.environment.current
    const name = await this.pick({
      placeholder: `Default environment for documents in "${folder}"`,
      detailOf: (name) => (name === folderDefault ? 'current' : undefined),
      clear: folderDefault ? { label: 'No folder default', detail: `for "${folder}"` } : undefined
    })
    if (name !== undefined) await this.environment.setFolderDefault(name)
  }

  /**
   * Lists the environments, plus a typed new name and the `clear` row. Resolves
   * to the chosen name (created if new), null for `clear`, undefined if dismissed.
   */
  private async pick(options: PickOptions): Promise<string | null | undefined> {
    const names = await this.environment.list()
    const items: QuickPickItem<Choice>[] = names.map((name) => ({
      label: name,
      detail: options.detailOf(name),
      value: { kind: 'set', name }
    }))
    if (options.clear) items.push({ ...options.clear, value: { kind: 'clear' } })

    const choice = await this.commandBar.pick<Choice>({
      placeholder: names.length > 0 ? options.placeholder : 'Name a new environment',
      items,
      create: (query) => {
        const name = query.trim()
        if (!isValidEnvironmentName(name) || names.includes(name)) return undefined
        return { label: name, detail: 'new environment', value: { kind: 'create', name } }
      }
    })
    if (!choice) return undefined
    if (choice.kind === 'clear') return null
    if (choice.kind === 'create') await this.environment.create(choice.name)
    return choice.name
  }
}

function folderNameOf(filePath: string): string {
  const parts = filePath.split(/[\\/]/).filter(Boolean)
  return parts.length > 1 ? parts[parts.length - 2] : filePath
}
