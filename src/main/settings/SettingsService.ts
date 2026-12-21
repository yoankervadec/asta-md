import { Emitter } from '@shared/events/Emitter'
import { DEFAULT_SETTINGS, type SettingKey, type Settings } from '@shared/settings/schema'
import { SettingsResolver } from '@shared/settings/SettingsResolver'
import { WatchedTextFile } from '../files/WatchedTextFile'
import { parseSettingsText, reportSettingsProblems } from './parseSettingsText'
import { addMissingSettings, settingsTemplate, writeSetting } from './settingsFileText'

/**
 * The user's settings.json: comments and trailing commas allowed (as in VS Code),
 * validated key by key, reloaded live.
 */
export class SettingsService {
  private readonly resolver = new SettingsResolver()
  private readonly file: WatchedTextFile
  private readonly didChange = new Emitter<Settings>()
  readonly onDidChange = this.didChange.event

  private current: Settings = DEFAULT_SETTINGS

  constructor(filePath: string) {
    this.file = new WatchedTextFile(filePath, settingsTemplate())
    this.file.onDidChange((text) => {
      this.current = this.parse(text)
      this.didChange.fire(this.current)
    })
  }

  get filePath(): string {
    return this.file.filePath
  }

  get settings(): Settings {
    return this.current
  }

  async initialize(): Promise<void> {
    await this.file.initialize()
    // Settings added since the file was written, listed commented out.
    const completed = addMissingSettings(this.file.content)
    if (completed !== undefined) {
      await this.file.write(completed).catch((error: unknown) => {
        console.warn(`[settings] could not add the new settings to ${this.filePath}:`, error)
      })
    }
    this.current = this.parse(this.file.content)
  }

  /**
   * Writes one value into settings.json (undefined: back to the default, the line
   * commented out again), keeping the rest of the file, comments included. Applies at once. Returns false, without
   * touching the file, when it has a syntax error or is not a JSON object.
   */
  setValue<K extends SettingKey>(key: K, value: Settings[K] | undefined): boolean {
    const text = writeSetting(this.file.content, key, value)
    if (text === undefined) return false
    this.file.write(text).catch((error: unknown) => {
      console.warn(`[settings] could not write ${this.filePath}:`, error)
    })
    return true
  }

  dispose(): void {
    this.file.dispose()
    this.didChange.dispose()
  }

  private parse(text: string): Settings {
    const parsed = parseSettingsText(text)
    const resolved = this.resolver.resolve(parsed.raw)
    reportSettingsProblems('settings.json', [...parsed.problems, ...resolved.problems])
    return resolved.settings
  }
}
