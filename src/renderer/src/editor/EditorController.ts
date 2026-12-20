import {
  EditorState,
  type Extension,
  type StateEffect,
  type Text,
  type TransactionSpec
} from '@codemirror/state'
import { EditorView, type Command } from '@codemirror/view'
import { Emitter } from '@shared/events/Emitter'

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

  private savedState: EditorState
  private view: EditorView | undefined

  constructor(initialText: string, extensions: readonly Extension[]) {
    this.savedState = EditorState.create({
      doc: initialText,
      extensions: [
        ...extensions,
        EditorView.updateListener.of((update) => {
          if (update.docChanged) this.didChangeDocument.fire(update.state.doc)
        })
      ]
    })
  }

  /** The live state (from the view when mounted). */
  get state(): EditorState {
    return this.view?.state ?? this.savedState
  }

  get document(): Text {
    return this.state.doc
  }

  get hasFocus(): boolean {
    return this.view?.hasFocus ?? false
  }

  mount(parent: HTMLElement): void {
    if (this.view) this.unmount()
    this.view = new EditorView({ state: this.savedState, parent })
  }

  unmount(): void {
    if (!this.view) return
    this.savedState = this.view.state
    this.view.destroy()
    this.view = undefined
  }

  focus(): void {
    this.view?.focus()
  }

  /**
   * Runs a CodeMirror command against the editor. Returns false if it did nothing
   * (or if the editor is not mounted).
   */
  run(command: Command): boolean {
    return this.view ? command(this.view) : false
  }

  /** Applies a change (one undo step), mounted or not. */
  apply(spec: TransactionSpec): void {
    if (this.view) return this.view.dispatch(spec)
    const transaction = this.savedState.update(spec)
    this.savedState = transaction.state
    if (transaction.docChanged) this.didChangeDocument.fire(transaction.newDoc)
  }

  /** Applies effects (e.g. compartment reconfigurations), mounted or not. */
  reconfigure(effects: readonly StateEffect<unknown>[]): void {
    if (this.view) this.view.dispatch({ effects })
    else this.savedState = this.savedState.update({ effects }).state
  }
}
