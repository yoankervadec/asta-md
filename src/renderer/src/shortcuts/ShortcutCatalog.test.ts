import { describe, expect, it } from 'vitest'
import type { CommandDescriptor, CommandId } from '@shared/commands/commands'
import type { KeybindingRule } from '@shared/keybindings/defaults'
import { KeybindingResolver } from '@shared/keybindings/KeybindingResolver'
import { ShortcutCatalog } from './ShortcutCatalog'

const commands: CommandDescriptor[] = [
  { id: 'save', title: 'Save', category: 'File' },
  { id: 'open', title: 'Open...', category: 'File' },
  { id: 'unbound', title: 'Unbound', category: 'File' },
  { id: 'find', title: 'Find', category: 'Edit' },
  { id: 'palette', title: 'Show All Commands', category: 'View' },
  { id: 'foldAll', title: 'Fold All', category: 'View' }
]

const rules = [
  { key: 'ctrl+s', mac: 'cmd+s', command: 'save' },
  { key: 'ctrl+o', mac: 'cmd+o', command: 'open' },
  { key: 'ctrl+f', mac: 'cmd+f', command: 'find' },
  { key: 'ctrl+shift+p', mac: 'cmd+shift+p', command: 'palette' },
  { key: 'f1', command: 'palette' },
  { key: 'ctrl+k ctrl+0', mac: 'cmd+k cmd+0', command: 'foldAll' }
] as unknown as KeybindingRule[]

function catalog(os: 'mac' | 'windows' = 'mac'): ShortcutCatalog {
  return new ShortcutCatalog(commands, new KeybindingResolver(rules, os))
}

const ids = (groups: ReturnType<ShortcutCatalog['search']>): string[][] =>
  groups.map((g) => [g.category, ...g.shortcuts.map((s) => s.id as string)])

describe('ShortcutCatalog', () => {
  it('lists every bound command by category, in the catalog order', () => {
    expect(ids(catalog().search(''))).toEqual([
      ['File', 'save', 'open'],
      ['Edit', 'find'],
      ['View', 'palette', 'foldAll']
    ])
  })

  it('shows every key of a command, as labelled on the OS', () => {
    const view = catalog('windows').search('')[2]
    expect(view.shortcuts[0].keys).toEqual(['Ctrl+Shift+P', 'F1'])
    expect(view.shortcuts[1].keys).toEqual(['Ctrl+K Ctrl+0'])
    expect(catalog('mac').search('')[0].shortcuts[0].keys).toEqual(['\u2318S'])
  })

  it('filters on the title and category, dropping empty groups', () => {
    expect(ids(catalog().search('fold'))).toEqual([['View', 'foldAll']])
    expect(ids(catalog().search('file'))).toEqual([['File', 'save', 'open']])
  })

  it('gives the matched characters of the title only', () => {
    const [group] = catalog().search('fold')
    expect(group.shortcuts[0].matches).toEqual([0, 1, 2, 3])
  })

  it('finds commands by their keys, as written in rules', () => {
    expect(ids(catalog().search('cmd+k'))).toEqual([['View', 'foldAll']])
    expect(ids(catalog().search('F1'))).toEqual([['View', 'palette']])
  })

  it('finds nothing for an unknown query', () => {
    expect(catalog().search('zzz')).toEqual([])
  })

  it('ignores commands with no key', () => {
    const all = catalog()
      .search('')
      .flatMap((g) => g.shortcuts.map((s) => s.id))
    expect(all).not.toContain('unbound' as CommandId)
  })
})
