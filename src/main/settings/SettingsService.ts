import { watch, type FSWatcher } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { basename, dirname } from 'node:path'
import { parse as parseJsonc, printParseErrorCode, type ParseError } from 'jsonc-parser'
import { Emitter } from '@shared/events/Emitter'
import { DEFAULT_SETTINGS, type Settings } from '@shared/settings/schema'
import { SettingsResolver, type SettingsProblem } from '@shared/settings/SettingsResolver'

const SETTINGS_TEMPLATE = `// Asta settings.
// Add only the values you want to change; everything else keeps its default.
// Changes apply as soon as you save this file.
{
  // "window.pinnedOpacity": 0.9,
  // "editor.fontSize": 14
}
`

const RELOAD_DELAY_MS = 100

/**
 * Owns the user's settings.json: creates it on first run, reads it (comments and
 * trailing commas allowed, as in VS Code), and reloads it whenever it changes on disk.
 */
export class SettingsService {
  private readonly resolver = new SettingsResolver()
  private readonly didChange = new Emitter<Settings>()
  readonly onDidChange = this.didChange.event

  private current: Settings = DEFAULT_SETTINGS
  private watcher: FSWatcher | undefined
  private reloadTimer: NodeJS.Timeout | undefined

  constructor(readonly filePath: string) {}

  get settings(): Settings {
    return this.current
  }

  async initialize(): Promise<void> {
    await this.ensureFileExists()
    this.current = await this.load()
    this.watch()
  }

  dispose(): void {
    this.watcher?.close()
    clearTimeout(this.reloadTimer)
    this.didChange.dispose()
  }

  private async ensureFileExists(): Promise<void> {
    await mkdir(dirname(this.filePath), { recursive: true })
    // 'wx' fails if the file exists, which is exactly what we want.
    await writeFile(this.filePath, SETTINGS_TEMPLATE, { flag: 'wx' }).catch(() => undefined)
  }

  private async load(): Promise<Settings> {
    let text: string
    try {
      text = await readFile(this.filePath, 'utf8')
    } catch {
      return DEFAULT_SETTINGS
    }
    const errors: ParseError[] = []
    const raw = parseJsonc(text, errors, { allowTrailingComma: true })
    const problems: SettingsProblem[] = errors.map((e) => ({
      key: '',
      message: `${printParseErrorCode(e.error)} at offset ${e.offset}`
    }))
    const resolved = this.resolver.resolve(raw)
    this.report([...problems, ...resolved.problems])
    return resolved.settings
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
  }

  private async reload(): Promise<void> {
    this.current = await this.load()
    this.didChange.fire(this.current)
  }

  // Phase 1: problems go to the terminal. Later they can be shown in the window.
  private report(problems: readonly SettingsProblem[]): void {
    for (const p of problems) {
      console.warn(`[settings] ${p.key ? `"${p.key}": ` : ''}${p.message}`)
    }
  }
}
