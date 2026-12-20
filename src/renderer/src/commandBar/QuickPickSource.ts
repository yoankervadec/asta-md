import type { CommandBarItem, CommandBarSource } from './CommandBarSource'
import { fuzzyMatch } from './fuzzyMatch'

export interface QuickPickItem<T> {
  readonly label: string
  /** Short note on the right ("current", "new environment"...). */
  readonly detail?: string
  /** Nesting depth, shown as an indent. */
  readonly indent?: number
  readonly value: T
}

export interface QuickPickOptions<T> {
  readonly placeholder: string
  readonly items: readonly QuickPickItem<T>[]
  /** Index in `items` of the row highlighted when the bar opens. */
  readonly active?: number
  /**
   * Offers an extra row built from what was typed (e.g. "create environment
   * 'x'"), listed after the matches. Return undefined to offer nothing.
   */
  readonly create?: (query: string) => QuickPickItem<T> | undefined
}

const CREATE_KEY = '\0create'

/** Choosing one value from a list, in the command bar. Settles a promise. */
export class QuickPickSource<T> implements CommandBarSource {
  private created: QuickPickItem<T> | undefined

  constructor(
    private readonly options: QuickPickOptions<T>,
    private readonly settle: (value: T | undefined) => void
  ) {}

  get placeholder(): string {
    return this.options.placeholder
  }

  get initialKey(): string | undefined {
    const active = this.options.active
    return active !== undefined && active >= 0 ? String(active) : undefined
  }

  search(query: string): CommandBarItem[] {
    const results: (CommandBarItem & { score: number; order: number })[] = []
    this.options.items.forEach((item, order) => {
      const match = fuzzyMatch(query, item.label)
      if (!match) return
      results.push({
        key: String(order),
        label: item.label,
        prefixLength: 0,
        hint: item.detail,
        indent: item.indent,
        matches: match.positions,
        score: match.score,
        order
      })
    })
    results.sort((a, b) => b.score - a.score || a.order - b.order)

    this.created = query.trim() ? this.options.create?.(query) : undefined
    if (this.created) {
      results.push({
        key: CREATE_KEY,
        label: this.created.label,
        prefixLength: 0,
        hint: this.created.detail,
        matches: [],
        score: 0,
        order: results.length
      })
    }
    return results
  }

  accept(item: CommandBarItem): void {
    const chosen = item.key === CREATE_KEY ? this.created : this.options.items[Number(item.key)]
    this.settle(chosen?.value)
  }

  cancel(): void {
    this.settle(undefined)
  }
}
