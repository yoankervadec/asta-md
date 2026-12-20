import type { MenuItemConstructorOptions } from 'electron'
import { describe, expect, it, vi } from 'vitest'
import type { ContextMenuActions, ContextMenuContext } from './ContextMenuBuilder'
import { MacContextMenuBuilder } from './MacContextMenuBuilder'
import { WindowsContextMenuBuilder } from './WindowsContextMenuBuilder'

function contextOf(overrides: Partial<ContextMenuContext> = {}): ContextMenuContext {
  return {
    misspelledWord: '',
    suggestions: [],
    selectionText: '',
    isEditable: true,
    editFlags: { canCut: false, canCopy: false, canPaste: true },
    ...overrides
  }
}

function actionsOf(): ContextMenuActions {
  return { replaceMisspelling: vi.fn(), learnSpelling: vi.fn(), lookUp: vi.fn() }
}

/** The menu as text: labels or roles, "---" for separators, "(off)" when disabled. */
function show(items: MenuItemConstructorOptions[]): string[] {
  return items.map((item) => {
    if (item.type === 'separator') return '---'
    const name = item.label ?? item.role ?? '?'
    return item.enabled === false ? `${name} (off)` : name
  })
}

const mac = new MacContextMenuBuilder()
const windows = new WindowsContextMenuBuilder()

describe('ContextMenuBuilder', () => {
  it('offers suggestions for a misspelled word, then Learn Spelling', () => {
    const actions = actionsOf()
    const items = mac.template(
      contextOf({ misspelledWord: 'tset', suggestions: ['test', 'set'], selectionText: 'tset' }),
      actions
    )
    expect(show(items).slice(0, 4)).toEqual(['test', 'set', '---', 'Learn Spelling'])

    items[0].click?.({} as never, undefined, {} as never)
    expect(actions.replaceMisspelling).toHaveBeenCalledWith('test')
    items[3].click?.({} as never, undefined, {} as never)
    expect(actions.learnSpelling).toHaveBeenCalledWith('tset')
  })

  it('says so when there are no suggestions', () => {
    const items = mac.template(contextOf({ misspelledWord: 'qzx' }), actionsOf())
    expect(show(items)[0]).toBe('No Guesses Found (off)')
  })

  it('shows Cut, Copy and Paste in editable text, greyed out when they cannot apply', () => {
    expect(show(windows.template(contextOf(), actionsOf()))).toEqual([
      'cut (off)',
      'copy (off)',
      'paste'
    ])
  })

  it('shows only Copy in a page that is not editable, and nothing without a selection', () => {
    const page = { isEditable: false, editFlags: { canCut: false, canCopy: true, canPaste: false } }
    expect(show(windows.template(contextOf({ ...page, selectionText: 'a' }), actionsOf()))).toEqual(
      ['copy']
    )
    expect(windows.template(contextOf(page), actionsOf())).toEqual([])
  })

  describe('on macOS', () => {
    it('adds Look Up for the selection, then Speech', () => {
      const items = mac.template(contextOf({ selectionText: 'word' }), actionsOf())
      expect(show(items)).toEqual([
        'Look Up “word”',
        '---',
        'cut (off)',
        'copy (off)',
        'paste',
        '---',
        'Speech'
      ])
    })

    it('shortens a long selection in Look Up', () => {
      const items = mac.template(
        contextOf({ selectionText: 'a rather long selection\nover two lines' }),
        actionsOf()
      )
      expect(items[0].label).toBe('Look Up “a rather long selection…”')
    })
  })

  it('uses the Windows wording on Windows, without Look Up or Speech', () => {
    const items = windows.template(
      contextOf({ misspelledWord: 'qzx', selectionText: 'qzx' }),
      actionsOf()
    )
    expect(show(items)).toEqual([
      'No suggestions (off)',
      '---',
      'Add to dictionary',
      '---',
      'cut (off)',
      'copy (off)',
      'paste'
    ])
  })
})
