import { commandTitle, type CommandDescriptor, type CommandId } from '@shared/commands/commands'
import type { KeybindingResolver } from '@shared/keybindings/KeybindingResolver'
import { fuzzyMatch } from '../commandBar/fuzzyMatch'

/** One command and the keys that run it. */
export interface Shortcut {
  readonly id: CommandId
  readonly title: string
  /** Every key that runs it, as shown on this OS ("\u21e7\u2318P", "F1"). */
  readonly keys: readonly string[]
  /** Characters of `title` matched by the query, for highlighting. */
  readonly matches: readonly number[]
}

/** The shortcuts of one category ("File", "Edit"...), in the catalog's order. */
export interface ShortcutGroup {
  readonly category: string
  readonly shortcuts: readonly Shortcut[]
}

interface Entry {
  readonly id: CommandId
  readonly category: string
  readonly title: string
  readonly keys: readonly string[]
  /** The keys as typed in keybinding rules ("cmd+k cmd+r"), to search them. */
  readonly keyText: string
}

/**
 * Every command that has a shortcut, grouped by category, as the Keyboard
 * Shortcuts sheet lists them. Built from the command catalog and the keybinding
 * rules, so it is never out of date. Pure: no DOM, tested on its own.
 *
 * A query keeps the commands whose "Category: Title" matches it (as in the
 * command bar), or whose keys contain it as typed in a rule ("cmd+k").
 */
export class ShortcutCatalog {
  private readonly entries: readonly Entry[]

  constructor(commands: readonly CommandDescriptor[], keybindings: KeybindingResolver) {
    this.entries = commands.flatMap((command) => {
      const id = command.id as CommandId
      const sequences = keybindings.allFor(id)
      if (sequences.length === 0) return []
      return [
        {
          id,
          category: command.category,
          title: commandTitle(command, keybindings.os),
          keys: unique(sequences.map((s) => s.toLabel(keybindings.os))),
          keyText: sequences.map((s) => s.toString()).join('\n')
        }
      ]
    })
  }

  /** The groups holding a match for `query`, in the catalog's order; all with an empty query. */
  search(query: string): ShortcutGroup[] {
    const keyQuery = query.trim().toLowerCase()
    const groups = new Map<string, Shortcut[]>()
    for (const entry of this.entries) {
      const matches = this.match(entry, query, keyQuery)
      if (!matches) continue
      const shortcut: Shortcut = { id: entry.id, title: entry.title, keys: entry.keys, matches }
      const group = groups.get(entry.category)
      if (group) group.push(shortcut)
      else groups.set(entry.category, [shortcut])
    }
    return [...groups].map(([category, shortcuts]) => ({ category, shortcuts }))
  }

  /** Matched positions in the title (possibly none), or null when the entry does not match. */
  private match(entry: Entry, query: string, keyQuery: string): number[] | null {
    const prefix = `${entry.category}: `
    const match = fuzzyMatch(query, prefix + entry.title)
    if (match) {
      return match.positions.filter((p) => p >= prefix.length).map((p) => p - prefix.length)
    }
    return keyQuery && entry.keyText.includes(keyQuery) ? [] : null
  }
}

function unique(values: readonly string[]): string[] {
  return [...new Set(values)]
}
