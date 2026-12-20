import { join } from 'node:path'
import { Emitter } from '@shared/events/Emitter'
import type { UserStyleSheetId, UserStyleSheets } from '@shared/ipc/contract'
import { WatchedTextFile } from '../files/WatchedTextFile'
import { EDITOR_CSS_TEMPLATE } from './templates'

/**
 * The user's own stylesheets, stored next to settings.json and reloaded live.
 * Each window injects them after the app's own styles.
 */
export class UserStyleService {
  private readonly sheets: Record<UserStyleSheetId, WatchedTextFile>
  private readonly didChange = new Emitter<UserStyleSheets>()
  readonly onDidChange = this.didChange.event

  constructor(directory: string) {
    this.sheets = {
      editor: new WatchedTextFile(join(directory, 'editor.css'), EDITOR_CSS_TEMPLATE)
    }
    for (const sheet of Object.values(this.sheets)) {
      sheet.onDidChange(() => this.didChange.fire(this.current))
    }
  }

  get current(): UserStyleSheets {
    return { editor: this.sheets.editor.content }
  }

  pathOf(id: UserStyleSheetId): string {
    return this.sheets[id].filePath
  }

  async initialize(): Promise<void> {
    await Promise.all(Object.values(this.sheets).map((sheet) => sheet.initialize()))
  }

  dispose(): void {
    for (const sheet of Object.values(this.sheets)) sheet.dispose()
    this.didChange.dispose()
  }
}
