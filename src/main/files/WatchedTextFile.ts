import { watch, type FSWatcher } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { basename, dirname } from 'node:path'
import { Emitter } from '@shared/events/Emitter'

const RELOAD_DELAY_MS = 100

/**
 * A user-editable text file (settings.json, editor.css...) that is reloaded
 * whenever it changes on disk. With a template, it is created on first run;
 * without one, a missing file simply reads as empty until it appears.
 */
export class WatchedTextFile {
  private readonly didChange = new Emitter<string>()
  readonly onDidChange = this.didChange.event

  private text = ''
  private watcher: FSWatcher | undefined
  private reloadTimer: NodeJS.Timeout | undefined

  constructor(
    readonly filePath: string,
    private readonly template: string | null
  ) {}

  get content(): string {
    return this.text
  }

  async initialize(): Promise<void> {
    await mkdir(dirname(this.filePath), { recursive: true })
    if (this.template !== null) {
      // 'wx' fails if the file exists, which is exactly what we want.
      await writeFile(this.filePath, this.template, { flag: 'wx' }).catch(() => undefined)
    }
    this.text = await this.read()
    this.watch()
  }

  dispose(): void {
    this.watcher?.close()
    clearTimeout(this.reloadTimer)
    this.didChange.dispose()
  }

  private async read(): Promise<string> {
    try {
      return await readFile(this.filePath, 'utf8')
    } catch {
      // Deleted or unreadable: behave as if it were empty.
      return ''
    }
  }

  /**
   * Watch the folder rather than the file: most editors (including ours) save by
   * writing a temp file and renaming it, which would detach a watcher on the file.
   */
  private watch(): void {
    const name = basename(this.filePath)
    this.watcher = watch(dirname(this.filePath), (_event, changed) => {
      if (changed !== name) return
      clearTimeout(this.reloadTimer)
      this.reloadTimer = setTimeout(() => void this.reload(), RELOAD_DELAY_MS)
    })
    // E.g. the folder was deleted. Without a listener this would crash the app.
    this.watcher.on('error', (error) => console.warn(`[files] ${this.filePath}:`, error.message))
  }

  private async reload(): Promise<void> {
    const text = await this.read()
    if (text === this.text) return
    this.text = text
    this.didChange.fire(text)
  }
}
