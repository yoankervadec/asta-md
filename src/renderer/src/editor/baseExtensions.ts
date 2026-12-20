import { defaultKeymap, history } from '@codemirror/commands'
import { markdown } from '@codemirror/lang-markdown'
import type { Extension } from '@codemirror/state'
import { drawSelection, EditorView, keymap } from '@codemirror/view'

/**
 * The editor's starting set of CodeMirror extensions. Later phases add theirs
 * (folding, highlighting, multi-cursor keys, formatter...) by appending to this list
 * or, for things that change at runtime, through compartments in EditorController.
 *
 * Undo/redo/select-all keys are deliberately NOT bound here: they are bound once in
 * shared/keybindings/defaults.ts and arrive through the native menu as commands, so
 * a key is never handled twice.
 */
export function baseExtensions(): Extension[] {
  return [
    history(),
    drawSelection(),
    markdown(),
    keymap.of(defaultKeymap.filter((binding) => binding.key !== 'Mod-a')),
    // Native spelling (macOS system checker; Windows spellchecker elsewhere).
    EditorView.contentAttributes.of({ spellcheck: 'true', autocorrect: 'off' })
  ]
}
