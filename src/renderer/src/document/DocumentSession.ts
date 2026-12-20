import type { Text } from '@codemirror/state'
import type { AstaBridge } from '@shared/ipc/bridge'
import type {
  DocumentInfo,
  DocumentSavedEvent,
  DocumentSnapshot,
  SaveResult
} from '@shared/ipc/contract'
import { Store } from '../base/Store'
import type { EditorController } from '../editor/EditorController'

export interface DocumentState extends DocumentInfo {
  readonly dirty: boolean
}

/**
 * The document edited in this window: its name, its path, and whether it differs
 * from what is on disk.
 *
 * "Dirty" compares the current text with the last saved text, so undoing back to
 * the saved version makes the document clean again (as in VS Code and TextEdit).
 * Each save is tagged with a revision number so that typing during a save is not
 * mistaken for saved text.
 */
export class DocumentSession extends Store<DocumentState> {
  private savedText: Text
  private revision = 0
  /** Text sent to main for saving, by revision, until main confirms. */
  private readonly inFlight = new Map<number, Text>()

  constructor(
    private readonly bridge: AstaBridge,
    private readonly editor: EditorController,
    info: DocumentInfo
  ) {
    super({ ...info, dirty: false })
    this.savedText = editor.document

    editor.onDidChangeDocument(() => {
      this.revision += 1
      this.refreshDirty()
    })
    bridge.on('document:saved', (event) => this.handleSaved(event))
  }

  save(saveAs = false): Promise<SaveResult> {
    return this.bridge.invoke('document:save', this.takeSnapshot(), { saveAs })
  }

  /** The current text, remembered so a later "saved" event can be matched to it. */
  takeSnapshot(): DocumentSnapshot {
    const text = this.editor.document
    this.inFlight.set(this.revision, text)
    return { content: text.toString(), revision: this.revision }
  }

  private handleSaved(event: DocumentSavedEvent): void {
    const text = this.inFlight.get(event.revision)
    if (text) this.savedText = text
    for (const revision of this.inFlight.keys()) {
      if (revision <= event.revision) this.inFlight.delete(revision)
    }
    this.update({ filePath: event.filePath, displayName: event.displayName })
    this.refreshDirty()
  }

  private refreshDirty(): void {
    // Text.eq returns early when lengths differ, so this is cheap while typing.
    const dirty = !this.editor.document.eq(this.savedText)
    if (dirty === this.current.dirty) return
    this.update({ dirty })
    void this.bridge.invoke('document:setDirty', dirty)
  }
}
