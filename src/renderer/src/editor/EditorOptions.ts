import { indentUnit } from '@codemirror/language'
import { Compartment, EditorState, type Extension } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import type { Settings } from '@shared/settings/schema'
import type { SettingsStore } from '../settings/SettingsStore'
import type { EditorController } from './EditorController'
import { folding } from './folding'

/**
 * Editor features that change while the window is open: from settings.json, or
 * toggled by a command (word wrap). Each lives in a CodeMirror Compartment, which
 * can be swapped without recreating the editor (no lost undo history or cursor).
 *
 * New runtime option = one compartment, one line in `extension()` and in `refresh()`.
 */
export class EditorOptions {
  private readonly wrapping = new Compartment()
  private readonly indentation = new Compartment()
  private readonly foldingControls = new Compartment()

  private editor: EditorController | undefined
  /** Set by "Toggle Word Wrap"; cleared when the setting itself changes. */
  private wordWrapOverride: boolean | undefined
  private lastWordWrapSetting: Settings['editor.wordWrap']

  constructor(private readonly settings: SettingsStore) {
    this.lastWordWrapSetting = settings.current['editor.wordWrap']
    settings.subscribe(() => this.onSettingsChanged())
  }

  /** The initial extensions, to pass to the EditorController. */
  extension(): Extension {
    return [
      this.wrapping.of(this.wrappingExtension()),
      this.indentation.of(this.indentationExtension()),
      this.foldingControls.of(this.foldingExtension())
    ]
  }

  attach(editor: EditorController): void {
    this.editor = editor
  }

  get isWrapping(): boolean {
    return this.wordWrapOverride ?? this.settings.current['editor.wordWrap'] === 'on'
  }

  toggleWordWrap(): boolean {
    this.wordWrapOverride = !this.isWrapping
    this.refresh()
    return true
  }

  private onSettingsChanged(): void {
    const wordWrap = this.settings.current['editor.wordWrap']
    if (wordWrap !== this.lastWordWrapSetting) {
      this.lastWordWrapSetting = wordWrap
      this.wordWrapOverride = undefined
    }
    this.refresh()
  }

  private refresh(): void {
    this.editor?.reconfigure([
      this.wrapping.reconfigure(this.wrappingExtension()),
      this.indentation.reconfigure(this.indentationExtension()),
      this.foldingControls.reconfigure(this.foldingExtension())
    ])
  }

  private wrappingExtension(): Extension {
    return this.isWrapping ? EditorView.lineWrapping : []
  }

  private indentationExtension(): Extension {
    const size = this.settings.current['editor.tabSize']
    return [indentUnit.of(' '.repeat(size)), EditorState.tabSize.of(size)]
  }

  private foldingExtension(): Extension {
    return folding(this.settings.current['editor.showFoldingControls'] !== 'never')
  }
}
