import type { Text } from '@codemirror/state'
import type { Disposable } from '@shared/events/Emitter'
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
 * Something to do to the document right before it is saved (format on save,
 * later: update a "modified" date...). It may change the text.
 */
export type SaveParticipant = () => void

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
  /**
   * Null when not known: the page was reloaded with unsaved changes, so the
   * document stays dirty until saved.
   */
  private savedText: Text | null
  private revision = 0
  /** Text sent to main for saving, by revision, until main confirms. */
  private readonly inFlight = new Map<number, Text>()
  private readonly saveParticipants: SaveParticipant[] = []

  constructor(
    private readonly bridge: AstaBridge,
    private readonly editor: EditorController,
    info: DocumentInfo,
    dirty = false
  ) {
    super({ ...info, dirty })
    this.savedText = dirty ? null : editor.document

    editor.onDidChangeDocument(() => {
      this.revision += 1
      this.refreshDirty()
    })
    bridge.on('document:saved', (event) => this.handleSaved(event))
  }

  save(saveAs = false): Promise<SaveResult> {
    return this.bridge.invoke('document:save', this.snapshotForSave(), { saveAs })
  }

  /**
   * Another document replaced this one in the editor (already done): it is the
   * saved text now. Saves still in flight belong to the old document.
   */
  reset(info: DocumentInfo): void {
    this.savedText = this.editor.document
    // A new revision, so an old save's revision can never match a new one's.
    this.revision += 1
    this.inFlight.clear()
    this.update({ filePath: info.filePath, displayName: info.displayName, dirty: false })
  }

  addSaveParticipant(participant: SaveParticipant): Disposable {
    this.saveParticipants.push(participant)
    return () => {
      const index = this.saveParticipants.indexOf(participant)
      if (index >= 0) this.saveParticipants.splice(index, 1)
    }
  }

  /**
   * The text to save: runs the save participants, then takes a snapshot. Used for
   * every save, including "Save" in the close dialog (which main requests).
   */
  snapshotForSave(): DocumentSnapshot {
    for (const participant of this.saveParticipants) {
      try {
        participant()
      } catch (error) {
        // A failing participant must never prevent saving.
        console.error('[document] save participant failed', error)
      }
    }
    return this.takeSnapshot()
  }

  /** The current text, remembered so a later "saved" event can be matched to it. */
  private takeSnapshot(): DocumentSnapshot {
    const text = this.editor.document
    this.inFlight.set(this.revision, text)
    return { content: text.toString(), revision: this.revision }
  }

  private handleSaved(event: DocumentSavedEvent): void {
    const text = this.inFlight.get(event.revision)
    // Every save is registered first: an unknown one was for a replaced document.
    if (!text) return
    this.savedText = text
    for (const revision of this.inFlight.keys()) {
      if (revision <= event.revision) this.inFlight.delete(revision)
    }
    this.update({ filePath: event.filePath, displayName: event.displayName })
    this.refreshDirty()
  }

  private refreshDirty(): void {
    // Text.eq returns early when lengths differ, so this is cheap while typing.
    const dirty = this.savedText === null || !this.editor.document.eq(this.savedText)
    if (dirty === this.current.dirty) return
    this.update({ dirty })
    void this.bridge.invoke('document:setDirty', dirty)
  }
}
