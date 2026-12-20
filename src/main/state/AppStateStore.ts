import { mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { EMPTY_APP_STATE, parseAppState, type AppState } from './appState'

/** Changes often come in bursts (several windows closing...): write once after them. */
const WRITE_DELAY_MS = 500

/**
 * The app's memory between launches (state.json in the app data folder): read
 * once at launch, then kept in memory. Changes are written after a short pause,
 * and at once by `flush()`, which the app calls as it quits.
 *
 * Unlike settings.json, the user never edits this file, so it is not watched.
 */
export class AppStateStore {
  private state: AppState = EMPTY_APP_STATE
  private timer: NodeJS.Timeout | undefined
  /** Writes run one after the other, so the last one written is the last one asked. */
  private writes: Promise<void> = Promise.resolve()
  /** Set by flush(): the app is quitting, nothing is written after that. */
  private closed = false

  constructor(
    readonly filePath: string,
    private readonly writeDelayMs = WRITE_DELAY_MS
  ) {}

  get current(): AppState {
    return this.state
  }

  /** Reads the file. A missing or unreadable file starts empty. */
  async initialize(): Promise<void> {
    try {
      this.state = parseAppState(await readFile(this.filePath, 'utf8'))
    } catch {
      this.state = EMPTY_APP_STATE
    }
  }

  /** Changes some fields; the file is written after a short pause. */
  update(patch: Partial<AppState>): void {
    this.state = { ...this.state, ...patch }
    if (this.closed) return
    clearTimeout(this.timer)
    this.timer = setTimeout(() => void this.write(), this.writeDelayMs)
  }

  /**
   * Writes now, synchronously: the app is quitting and may not wait for a
   * promise. Later changes are no longer written.
   */
  flush(): void {
    clearTimeout(this.timer)
    this.closed = true
    try {
      mkdirSync(dirname(this.filePath), { recursive: true })
      const temp = `${this.filePath}.quit.tmp`
      writeFileSync(temp, this.serialize())
      renameSync(temp, this.filePath)
    } catch (error) {
      console.warn(`[state] could not write ${this.filePath}:`, error)
    }
  }

  /** Waits for pending writes (for tests). */
  whenWritten(): Promise<void> {
    return this.writes
  }

  private write(): Promise<void> {
    const text = this.serialize()
    const temp = `${this.filePath}.${process.pid}.tmp`
    this.writes = this.writes
      .then(async () => {
        if (this.closed) return // flush() has written the final state.
        await mkdir(dirname(this.filePath), { recursive: true })
        await writeFile(temp, text)
        await rename(temp, this.filePath)
      })
      .catch((error: unknown) => console.warn(`[state] could not write ${this.filePath}:`, error))
    return this.writes
  }

  private serialize(): string {
    return `${JSON.stringify(this.state, null, 2)}\n`
  }
}
