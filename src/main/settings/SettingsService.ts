import { parse as parseJsonc, printParseErrorCode, type ParseError } from 'jsonc-parser'
import { Emitter } from '@shared/events/Emitter'
import { DEFAULT_SETTINGS, type Settings } from '@shared/settings/schema'
import { SettingsResolver, type SettingsProblem } from '@shared/settings/SettingsResolver'
import { WatchedTextFile } from '../files/WatchedTextFile'

const SETTINGS_TEMPLATE = `// Asta settings.
// Add only the values you want to change; everything else keeps its default.
// Changes apply as soon as you save this file.
{
  // "window.pinnedOpacity": 0.9,
  // "editor.fontSize": 14,
  // "editor.wordWrap": "on"
}
`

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
    this.file = new WatchedTextFile(filePath, SETTINGS_TEMPLATE)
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
    this.current = this.parse(this.file.content)
  }

  dispose(): void {
    this.file.dispose()
    this.didChange.dispose()
  }

  private parse(text: string): Settings {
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

  // Problems go to the terminal for now. Later they can be shown in the window.
  private report(problems: readonly SettingsProblem[]): void {
    for (const p of problems) {
      console.warn(`[settings] ${p.key ? `"${p.key}": ` : ''}${p.message}`)
    }
  }
}
