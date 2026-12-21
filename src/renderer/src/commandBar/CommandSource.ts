import { ALL_COMMANDS, commandTitle, type CommandId } from '@shared/commands/commands'
import type { KeybindingResolver } from '@shared/keybindings/KeybindingResolver'
import type { CommandRegistry } from '../commands/CommandRegistry'
import type { CommandBarItem, CommandBarSource } from './CommandBarSource'
import { fuzzyMatch } from './fuzzyMatch'

const RECENT_KEY = 'asta.commandBar.recent'
const RECENT_LIMIT = 8

interface Entry {
  readonly id: CommandId
  readonly label: string
  readonly prefixLength: number
  readonly keybinding: string | undefined
}

/**
 * Every command, as "Category: Title" with its shortcut. Recently run commands
 * come first when the query is empty, and win ties after. They are kept in
 * localStorage, so every window shares them.
 */
export class CommandSource implements CommandBarSource {
  readonly placeholder = 'Run a command'
  private readonly entries: readonly Entry[]

  constructor(
    private readonly commands: CommandRegistry,
    keybindings: KeybindingResolver
  ) {
    this.entries = ALL_COMMANDS.filter((c) => c.palette !== false).map((c) => ({
      id: c.id as CommandId,
      label: `${c.category}: ${commandTitle(c, keybindings.os)}`,
      prefixLength: c.category.length + 2,
      keybinding: keybindings.primaryFor(c.id as CommandId)?.toLabel(keybindings.os)
    }))
  }

  search(query: string): CommandBarItem[] {
    const recent = this.recent()
    const recency = (id: CommandId): number => {
      const index = recent.indexOf(id)
      return index < 0 ? recent.length : index
    }
    const results: (CommandBarItem & { id: CommandId; score: number; order: number })[] = []
    this.entries.forEach((entry, order) => {
      const match = fuzzyMatch(query, entry.label)
      if (!match) return
      results.push({
        key: entry.id,
        id: entry.id,
        label: entry.label,
        prefixLength: entry.prefixLength,
        hint: entry.keybinding,
        matches: match.positions,
        score: match.score,
        order
      })
    })
    return results.sort(
      (a, b) => b.score - a.score || recency(a.id) - recency(b.id) || a.order - b.order
    )
  }

  async accept(item: CommandBarItem): Promise<void> {
    const id = item.key as CommandId
    this.remember(id)
    await this.commands.execute(id)
  }

  cancel(): void {
    // Nothing waits on the command list.
  }

  private recent(): CommandId[] {
    try {
      const value: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]')
      return Array.isArray(value) ? (value as CommandId[]) : []
    } catch {
      return []
    }
  }

  private remember(id: CommandId): void {
    const recent = [id, ...this.recent().filter((r) => r !== id)].slice(0, RECENT_LIMIT)
    localStorage.setItem(RECENT_KEY, JSON.stringify(recent))
  }
}
