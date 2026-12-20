import { redo, selectAll, undo } from '@codemirror/commands'
import { EditorState, type Extension, type Text } from '@codemirror/state'
import { EditorView, type Command } from '@codemirror/view'
import { Emitter } from '@shared/events/Emitter'
import { baseExtensions } from './baseExtensions'

/**
 * Owns the CodeMirror editor. React only gives it a DOM element to live in; the
 * document text never goes through React state.
 *
 * The EditorState survives unmounting (React StrictMode mounts twice in
 * development), so the view can be destroyed and recreated without losing text,
 * selection or undo history.
 */
export class EditorController {
  private readonly didChangeDocument = new Emitter<Text>()
  readonly onDidChangeDocument = this.didChangeDocument.event

  private state: EditorState
  private view: EditorView | undefined

  constructor(initialText: string, extensions: readonly Extension[] = baseExtensions()) {
    this.state = EditorState.create({
      doc: initialText,
      extensions: [
        ...extensions,
        EditorView.updateListener.of((update) => {
          if (update.docChanged) this.didChangeDocument.fire(update.state.doc)
        })
      ]
    })
  }

  get document(): Text {
    return this.view?.state.doc ?? this.state.doc
  }

  mount(parent: HTMLElement): void {
    if (this.view) this.unmount()
    this.view = new EditorView({ state: this.state, parent })
  }

  unmount(): void {
    if (!this.view) return
    this.state = this.view.state
    this.view.destroy()
    this.view = undefined
  }

  focus(): void {
    this.view?.focus()
  }

  /** Runs a CodeMirror command against the editor. Returns false if it did nothing. */
  run(command: Command): boolean {
    if (!this.view) return false
    const handled = command(this.view)
    this.view.focus()
    return handled
  }

  undo(): boolean {
    return this.run(undo)
  }

  redo(): boolean {
    return this.run(redo)
  }

  selectAll(): boolean {
    return this.run(selectAll)
  }
}
