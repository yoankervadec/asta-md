import { Commands } from '@shared/commands/commands'
import {
  isValidComponentName,
  type ComponentLanguage
} from '@shared/components/ComponentDefinition'
import type { AstaBridge } from '@shared/ipc/bridge'
import type { NewComponentRequest } from '@shared/ipc/contract'
import type { CommandBar } from '../commandBar/CommandBar'
import type { ComponentStore } from '../components/ComponentStore'
import type { ComponentAssist } from '../editor/ComponentAssist'
import type { DocumentEnvironment } from '../environment/DocumentEnvironment'
import type { CommandContribution, CommandRegistry } from './CommandRegistry'

type NameChoice = { readonly kind: 'open' | 'create'; readonly name: string }

/**
 * - "Go to Component...": opens the file of the component under the cursor, or
 *   of one picked from the components this document can use.
 * - "New Component...": asks for a name, where (global or the document's
 *   environment) and a language, then main creates the file from a template and
 *   opens it. Picking an existing name opens that component instead. The
 *   "Create <Name>" fix of an unknown component starts here too, with its name.
 */
export class ComponentCommands implements CommandContribution {
  constructor(
    private readonly bridge: AstaBridge,
    private readonly store: ComponentStore,
    private readonly assist: ComponentAssist,
    private readonly environment: DocumentEnvironment,
    private readonly commandBar: CommandBar
  ) {}

  register(commands: CommandRegistry): void {
    commands.register(Commands.goToComponent.id, () => this.goTo())
    commands.register(Commands.newComponent.id, () => this.create())
    this.assist.onDidRequestCreate((name) => void this.createNamed(name))
  }

  private async goTo(): Promise<void> {
    const name = this.knownAtCursor() ?? (await this.pickExisting())
    if (name) await this.open(name)
  }

  private async create(): Promise<void> {
    const choice = await this.pickName()
    if (!choice) return
    if (choice.kind === 'open') return this.open(choice.name)
    await this.createNamed(choice.name)
  }

  /** Asks where and in which language, then creates `name` and opens it. */
  private async createNamed(name: string): Promise<void> {
    if (this.store.current.components.get(name)) return this.open(name)
    const scope = await this.pickScope()
    if (!scope) return
    const language = await this.pickLanguage()
    if (!language) return
    const request: NewComponentRequest = { name, language, scope }
    await this.bridge.invoke('components:create', request)
  }

  private async open(name: string): Promise<void> {
    await this.bridge.invoke('components:open', name)
  }

  private knownAtCursor(): string | undefined {
    const name = this.assist.componentAtCursor()
    return name && this.store.current.components.get(name) ? name : undefined
  }

  private pickExisting(): Promise<string | undefined> {
    const definitions = this.store.current.components.all()
    return this.commandBar.pick({
      placeholder: definitions.length > 0 ? 'Component to open' : 'No components yet',
      items: definitions.map((d) => ({ label: d.name, detail: d.description, value: d.name }))
    })
  }

  /** A typed name (capitalized for the user), or an existing component to open. */
  private pickName(): Promise<NameChoice | undefined> {
    const components = this.store.current.components
    return this.commandBar.pick<NameChoice>({
      placeholder: 'Name of the new component, e.g. CourseHeader',
      items: components.all().map((d) => ({
        label: d.name,
        detail: 'open existing',
        value: { kind: 'open', name: d.name }
      })),
      create: (query) => {
        const typed = query.trim()
        const name = typed.charAt(0).toUpperCase() + typed.slice(1)
        if (!isValidComponentName(name) || components.get(name)) return undefined
        return { label: name, detail: 'new component', value: { kind: 'create', name } }
      }
    })
  }

  /** Only asked when the document has an environment that exists. */
  private async pickScope(): Promise<NewComponentRequest['scope'] | undefined> {
    const { name, exists } = this.environment.current
    if (!name || !exists) return 'global'
    return this.commandBar.pick<NewComponentRequest['scope']>({
      placeholder: 'Where should the component live?',
      items: [
        { label: `Environment "${name}"`, detail: 'only its documents', value: 'environment' },
        { label: 'Global', detail: 'every document', value: 'global' }
      ]
    })
  }

  private pickLanguage(): Promise<ComponentLanguage | undefined> {
    return this.commandBar.pick<ComponentLanguage>({
      placeholder: 'Language of the component',
      items: [
        { label: 'HTML', detail: 'layout and styles', value: 'html' },
        { label: 'Markdown', detail: 'text', value: 'markdown' }
      ]
    })
  }
}
