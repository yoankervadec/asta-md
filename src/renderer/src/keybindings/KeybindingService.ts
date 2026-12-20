import { Prec, type Extension } from '@codemirror/state'
import { EditorView, keymap, type KeyBinding } from '@codemirror/view'
import type { KeybindingRule } from '@shared/keybindings/defaults'
import { keyForPlatform } from '@shared/keybindings/KeybindingResolver'
import { KeySequence, type KeyChord, type OperatingSystem } from '@shared/keybindings/KeySequence'
import { WhenExpression } from '@shared/keybindings/WhenExpression'
import type { CommandRegistry } from '../commands/CommandRegistry'
import type { ContextKeyService } from './ContextKeyService'

/** A binding CodeMirror's keymap cannot match itself (see `macOptionBindings`). */
interface OptionBinding {
  readonly chord: KeyChord
  readonly run: () => boolean
}

/**
 * Turns keybinding rules into a CodeMirror keymap that runs commands by id.
 *
 * This is the one place keys are handled. Electron gives the page the first chance
 * at every key press; when a binding here runs, the event is consumed and the
 * native menu never sees it. The menu only shows the shortcuts, and handles them
 * itself when the editor does not have focus.
 */
export class KeybindingService {
  private readonly bindings: KeyBinding[] = []
  /**
   * On macOS, Option+letter types a character (Option+Z gives "Ω"), so CodeMirror
   * never matches such bindings. Bound combinations are matched here instead, by
   * the key's letter on the user's layout. Unbound ones still type their character.
   */
  private readonly macOptionBindings: OptionBinding[] = []

  constructor(
    rules: readonly KeybindingRule[],
    private readonly os: OperatingSystem,
    private readonly commands: CommandRegistry,
    private readonly context: ContextKeyService
  ) {
    // CodeMirror tries bindings in order; VS Code lets later rules win. Reverse.
    for (const rule of [...rules].reverse()) this.add(rule)
  }

  /**
   * Highest precedence: our bindings win over CodeMirror's built-in keymaps,
   * including the Markdown keymap's Enter (list continuation), which still runs
   * when our Enter binding declines the key.
   */
  extension(): Extension {
    return Prec.highest([
      keymap.of(this.bindings),
      this.macOptionBindings.length > 0
        ? EditorView.domEventHandlers({ keydown: (event) => this.runMacOptionBinding(event) })
        : []
    ])
  }

  private add(rule: KeybindingRule): void {
    try {
      const sequence = KeySequence.parse(keyForPlatform(rule, this.os))
      const when = rule.when ? WhenExpression.parse(rule.when) : undefined
      const run = (): boolean => {
        if (when && !when.evaluate(this.context.lookup)) return false
        return this.commands.tryExecute(rule.command)
      }
      this.bindings.push({ key: sequence.toCodeMirror(), run })

      const [chord] = sequence.chords
      if (this.os === 'mac' && !sequence.isChord && this.isOptionCharacter(chord)) {
        this.macOptionBindings.push({ chord, run })
      }
    } catch (error) {
      // One bad rule (e.g. a typo in the user's keybindings.json) must not break the rest.
      console.warn(`[keybindings] Ignoring rule for "${rule.command}":`, error)
    }
  }

  private isOptionCharacter(chord: KeyChord): boolean {
    const { alt, ctrl, meta } = chord.modifiers
    return alt && !ctrl && !meta && /^[a-z0-9]$/.test(chord.key)
  }

  private runMacOptionBinding(event: KeyboardEvent): boolean {
    if (!event.altKey || event.ctrlKey || event.metaKey) return false
    // keyCode follows the layout's letters (the key labelled Z gives 90 on AZERTY too).
    const key = String.fromCharCode(event.keyCode).toLowerCase()
    for (const { chord, run } of this.macOptionBindings) {
      if (chord.key === key && chord.modifiers.shift === event.shiftKey && run()) {
        event.preventDefault()
        return true
      }
    }
    return false
  }
}
