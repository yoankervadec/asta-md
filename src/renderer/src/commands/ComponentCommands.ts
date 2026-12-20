import { Commands } from '@shared/commands/commands'
import type { AstaBridge } from '@shared/ipc/bridge'
import type { CommandBar } from '../commandBar/CommandBar'
import type { ComponentStore } from '../components/ComponentStore'
import type { ComponentAssist } from '../editor/ComponentAssist'
import type { CommandContribution, CommandRegistry } from './CommandRegistry'

/**
 * "Go to Component...": opens the file of the component under the cursor, or of
 * one picked from the components this document can use.
 */
export class ComponentCommands implements CommandContribution {
  constructor(
    private readonly bridge: AstaBridge,
    private readonly store: ComponentStore,
    private readonly assist: ComponentAssist,
    private readonly commandBar: CommandBar
  ) {}

  register(commands: CommandRegistry): void {
    commands.register(Commands.goToComponent.id, () => this.goTo())
  }

  private async goTo(): Promise<void> {
    const name = this.knownAtCursor() ?? (await this.pick())
    if (name) await this.bridge.invoke('components:open', name)
  }

  private knownAtCursor(): string | undefined {
    const name = this.assist.componentAtCursor()
    return name && this.store.current.components.get(name) ? name : undefined
  }

  private pick(): Promise<string | undefined> {
    const definitions = this.store.current.components.all()
    return this.commandBar.pick({
      placeholder: definitions.length > 0 ? 'Component to open' : 'No components yet',
      items: definitions.map((d) => ({ label: d.name, detail: d.description, value: d.name }))
    })
  }
}
