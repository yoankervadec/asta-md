import { join } from 'node:path'
import { Emitter } from '@shared/events/Emitter'
import { WatchedTextFile } from '../files/WatchedTextFile'
import { EDITOR_CSS_TEMPLATE, PREVIEW_CSS_TEMPLATE } from './templates'

/** Which page a user stylesheet styles: the editor window, or the preview window. */
export type StyleTarget = 'editor' | 'preview'

/** The global sheets (the environment's come from its folder), by target. */
export type GlobalStyleSheets = Readonly<Record<StyleTarget, string>>

/**
 * The user's own stylesheets, stored next to settings.json and reloaded live:
 * editor.css for the editor window, preview.css for the preview. Each page
 * injects its sheet after the app's own styles.
 */
export class UserStyleService {
  private readonly sheets: Record<StyleTarget, WatchedTextFile>
  private readonly didChange = new Emitter<GlobalStyleSheets>()
  readonly onDidChange = this.didChange.event

  constructor(directory: string) {
    this.sheets = {
      editor: new WatchedTextFile(join(directory, 'editor.css'), EDITOR_CSS_TEMPLATE),
      preview: new WatchedTextFile(join(directory, 'preview.css'), PREVIEW_CSS_TEMPLATE)
    }
    for (const sheet of Object.values(this.sheets)) {
      sheet.onDidChange(() => this.didChange.fire(this.current))
    }
  }

  get current(): GlobalStyleSheets {
    return { editor: this.sheets.editor.content, preview: this.sheets.preview.content }
  }

  pathOf(target: StyleTarget): string {
    return this.sheets[target].filePath
  }

  async initialize(): Promise<void> {
    await Promise.all(Object.values(this.sheets).map((sheet) => sheet.initialize()))
  }

  dispose(): void {
    for (const sheet of Object.values(this.sheets)) sheet.dispose()
    this.didChange.dispose()
  }
}
