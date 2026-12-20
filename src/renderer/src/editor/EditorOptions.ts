import { indentUnit } from '@codemirror/language'
import { Compartment, EditorState, type Extension } from '@codemirror/state'
import { drawSelection, EditorView, scrollPastEnd } from '@codemirror/view'
import type { Settings } from '@shared/settings/schema'
import type { SettingsStore } from '../settings/SettingsStore'
import { autoCloseBrackets } from './brackets'
import type { EditorController } from './EditorController'
import { currentLineHighlight } from './currentLine'
import { folding } from './folding'
import { focusMode, typewriterMode } from './writingModes'

/**
 * An on/off option that comes from a setting, and that a command can flip for
 * this window only. Changing the setting itself drops the flip.
 */
export class SettingToggle {
  private override: boolean | undefined
  private lastSetting: boolean

  constructor(
    private readonly settings: SettingsStore,
    private readonly read: (settings: Settings) => boolean,
    private readonly changed: () => void
  ) {
    this.lastSetting = read(settings.current)
  }

  get on(): boolean {
    return this.override ?? this.read(this.settings.current)
  }

  toggle(): boolean {
    this.override = !this.on
    this.changed()
    return true
  }

  /** The settings changed: a new value of this one replaces the flip. */
  settingsChanged(): void {
    const setting = this.read(this.settings.current)
    if (setting === this.lastSetting) return
    this.lastSetting = setting
    this.override = undefined
  }
}

/**
 * Editor features that change while the window is open: from settings.json, or
 * toggled by a command (word wrap, typewriter and focus modes). Each lives in a CodeMirror Compartment, which
 * can be swapped without recreating the editor (no lost undo history or cursor).
 *
 * New runtime option = one compartment, one line in `extension()` and in `refresh()`.
 */
export class EditorOptions {
  private readonly wrapping = new Compartment()
  private readonly indentation = new Compartment()
  private readonly foldingControls = new Compartment()
  private readonly lineHighlight = new Compartment()
  private readonly cursor = new Compartment()
  private readonly scrolling = new Compartment()
  private readonly brackets = new Compartment()
  private readonly writing = new Compartment()

  private editor: EditorController | undefined
  /** editor.wordWrap, flipped by "Word Wrap". */
  readonly wordWrap: SettingToggle
  /** editor.typewriterMode, flipped by "Typewriter Mode". */
  readonly typewriter: SettingToggle
  /** editor.focusMode, flipped by "Focus Mode". */
  readonly focus: SettingToggle

  constructor(private readonly settings: SettingsStore) {
    const refresh = (): void => this.refresh()
    this.wordWrap = new SettingToggle(settings, (s) => s['editor.wordWrap'] === 'on', refresh)
    this.typewriter = new SettingToggle(settings, (s) => s['editor.typewriterMode'], refresh)
    this.focus = new SettingToggle(settings, (s) => s['editor.focusMode'], refresh)
    settings.subscribe(() => this.onSettingsChanged())
  }

  /** The initial extensions, to pass to the EditorController. */
  extension(): Extension {
    return [
      this.wrapping.of(this.wrappingExtension()),
      this.indentation.of(this.indentationExtension()),
      this.foldingControls.of(this.foldingExtension()),
      this.lineHighlight.of(this.lineHighlightExtension()),
      this.cursor.of(this.cursorExtension()),
      this.scrolling.of(this.scrollingExtension()),
      this.brackets.of(this.bracketsExtension()),
      this.writing.of(this.writingExtension())
    ]
  }

  attach(editor: EditorController): void {
    this.editor = editor
  }

  private onSettingsChanged(): void {
    for (const toggle of [this.wordWrap, this.typewriter, this.focus]) toggle.settingsChanged()
    this.refresh()
  }

  /** Applies every option again, e.g. to a fresh editor state (another document). */
  refresh(): void {
    this.editor?.reconfigure([
      this.wrapping.reconfigure(this.wrappingExtension()),
      this.indentation.reconfigure(this.indentationExtension()),
      this.foldingControls.reconfigure(this.foldingExtension()),
      this.lineHighlight.reconfigure(this.lineHighlightExtension()),
      this.cursor.reconfigure(this.cursorExtension()),
      this.scrolling.reconfigure(this.scrollingExtension()),
      this.brackets.reconfigure(this.bracketsExtension()),
      this.writing.reconfigure(this.writingExtension())
    ])
  }

  private wrappingExtension(): Extension {
    return this.wordWrap.on ? EditorView.lineWrapping : []
  }

  private indentationExtension(): Extension {
    const size = this.settings.current['editor.tabSize']
    const unit = this.settings.current['editor.insertSpaces'] ? ' '.repeat(size) : '\t'
    return [indentUnit.of(unit), EditorState.tabSize.of(size)]
  }

  private foldingExtension(): Extension {
    return folding(this.settings.current['editor.showFoldingControls'] !== 'never')
  }

  private lineHighlightExtension(): Extension {
    return this.settings.current['editor.renderLineHighlight'] === 'line'
      ? currentLineHighlight()
      : []
  }

  /** Our cursor and selection drawing; "smooth" fades it (see theme.ts). */
  private cursorExtension(): Extension {
    const blinking = this.settings.current['editor.cursorBlinking']
    return [
      drawSelection({ cursorBlinkRate: blinking === 'solid' ? 0 : 1200 }),
      blinking === 'smooth' ? EditorView.editorAttributes.of({ class: 'cm-smoothCaret' }) : []
    ]
  }

  private scrollingExtension(): Extension {
    return this.settings.current['editor.scrollBeyondLastLine'] ? scrollPastEnd() : []
  }

  private writingExtension(): Extension {
    return [this.typewriter.on ? typewriterMode() : [], this.focus.on ? focusMode() : []]
  }

  private bracketsExtension(): Extension {
    return this.settings.current['editor.autoClosingBrackets'] === 'always'
      ? autoCloseBrackets()
      : []
  }
}
