import { describe, expect, it } from 'vitest'
import { Commands, isCommandId } from '../commands/commands'
import { DEFAULT_KEYBINDINGS } from './defaults'
import { KeybindingResolver, keyForPlatform } from './KeybindingResolver'
import { KeyChord, KeySequence } from './KeySequence'
import { WhenExpression } from './WhenExpression'

describe('KeyChord', () => {
  it('parses modifiers in any order and aliases', () => {
    const chord = KeyChord.parse('Shift+CMD+s')
    expect(chord.modifiers).toEqual({ ctrl: false, shift: true, alt: false, meta: true })
    expect(chord.key).toBe('s')
    expect(KeyChord.parse('option+z').modifiers.alt).toBe(true)
  })

  it('parses the plus key', () => {
    expect(KeyChord.parse('cmd++').key).toBe('+')
  })

  it('rejects unknown modifiers', () => {
    expect(() => KeyChord.parse('hyper+s')).toThrow(/Unknown modifier/)
  })

  it('converts to Electron accelerators per OS', () => {
    expect(KeyChord.parse('cmd+shift+s').toAccelerator('mac')).toBe('Shift+Command+S')
    expect(KeyChord.parse('alt+up').toAccelerator('mac')).toBe('Option+Up')
    expect(KeyChord.parse('ctrl+alt+[').toAccelerator('windows')).toBe('Control+Alt+[')
  })
})

describe('KeySequence', () => {
  it('parses chords separated by spaces', () => {
    const sequence = KeySequence.parse('cmd+k  cmd+0')
    expect(sequence.chords).toHaveLength(2)
    expect(sequence.toString()).toBe('cmd+k cmd+0')
  })

  it('has no accelerator for multi-chord sequences', () => {
    expect(KeySequence.parse('cmd+k cmd+0').toAccelerator('mac')).toBeUndefined()
    expect(KeySequence.parse('cmd+s').toAccelerator('mac')).toBe('Command+S')
  })
})

describe('KeybindingResolver', () => {
  const rules = [
    { key: 'ctrl+s', mac: 'cmd+s', command: Commands.save.id },
    { key: 'ctrl+y', command: Commands.redo.id },
    { key: 'ctrl+shift+z', mac: 'cmd+shift+z', command: Commands.redo.id }
  ]

  it('uses the mac key on macOS and the plain key elsewhere', () => {
    expect(new KeybindingResolver(rules, 'mac').primaryFor(Commands.save.id)?.toString()).toBe(
      'cmd+s'
    )
    expect(new KeybindingResolver(rules, 'windows').primaryFor(Commands.save.id)?.toString()).toBe(
      'ctrl+s'
    )
  })

  it('keeps every binding of a command, first one primary', () => {
    const resolver = new KeybindingResolver(rules, 'windows')
    expect(resolver.allFor(Commands.redo.id).map(String)).toEqual(['ctrl+y', 'ctrl+shift+z'])
    expect(resolver.primaryFor(Commands.undo.id)).toBeUndefined()
  })
})

describe('CodeMirror key names', () => {
  it('converts chords and sequences', () => {
    expect(KeySequence.parse('cmd+shift+k').toCodeMirror()).toBe('Shift-Meta-k')
    expect(KeySequence.parse('alt+cmd+up').toCodeMirror()).toBe('Alt-Meta-ArrowUp')
    expect(KeySequence.parse('shift+f3').toCodeMirror()).toBe('Shift-F3')
    expect(KeySequence.parse('cmd+k cmd+0').toCodeMirror()).toBe('Meta-k Meta-0')
  })
})

describe('UI labels', () => {
  it('uses symbols on macOS, in the system order', () => {
    expect(KeySequence.parse('cmd+shift+p').toLabel('mac')).toBe('\u21e7\u2318P')
    expect(KeySequence.parse('alt+cmd+up').toLabel('mac')).toBe('\u2325\u2318\u2191')
    expect(KeySequence.parse('cmd+k cmd+0').toLabel('mac')).toBe('\u2318K \u23180')
  })

  it('uses words elsewhere', () => {
    expect(KeySequence.parse('ctrl+shift+p').toLabel('windows')).toBe('Ctrl+Shift+P')
    expect(KeySequence.parse('escape').toLabel('linux')).toBe('Esc')
    expect(KeySequence.parse('shift+alt+f').toLabel('windows')).toBe('Alt+Shift+F')
  })
})

describe('DEFAULT_KEYBINDINGS', () => {
  it('parses on every OS, and every command exists', () => {
    for (const os of ['mac', 'windows', 'linux'] as const) {
      for (const rule of DEFAULT_KEYBINDINGS) {
        expect(() => KeySequence.parse(keyForPlatform(rule, os)).toCodeMirror()).not.toThrow()
        expect(isCommandId(rule.command)).toBe(true)
        if (rule.when) expect(() => WhenExpression.parse(rule.when!)).not.toThrow()
      }
    }
  })
})
