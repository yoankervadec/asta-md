import { join } from 'node:path'
import { Emitter } from '@shared/events/Emitter'
import type { Settings } from '@shared/settings/schema'
import { SettingsResolver } from '@shared/settings/SettingsResolver'
import { WatchedTextFile } from '../files/WatchedTextFile'
import { parseSettingsText, reportSettingsProblems } from '../settings/parseSettingsText'

/**
 * One environment: a folder holding a settings.json (overrides on top of the
 * global settings) and an editor.css (added after the global one). Both files are
 * optional and reload live. Later, components will live here too.
 */
export class Environment {
  private readonly resolver = new SettingsResolver()
  private readonly settingsFile: WatchedTextFile
  private readonly styleFile: WatchedTextFile
  private readonly didChange = new Emitter<void>()
  readonly onDidChange = this.didChange.event

  private currentOverrides: Partial<Settings> = {}

  constructor(
    readonly name: string,
    readonly directory: string
  ) {
    this.settingsFile = new WatchedTextFile(join(directory, 'settings.json'), null)
    this.styleFile = new WatchedTextFile(join(directory, 'editor.css'), null)
    this.settingsFile.onDidChange((text) => {
      this.currentOverrides = this.parse(text)
      this.didChange.fire()
    })
    this.styleFile.onDidChange(() => this.didChange.fire())
  }

  get settingsPath(): string {
    return this.settingsFile.filePath
  }

  get stylePath(): string {
    return this.styleFile.filePath
  }

  /** The settings this environment changes, all valid. */
  get overrides(): Partial<Settings> {
    return this.currentOverrides
  }

  get css(): string {
    return this.styleFile.content
  }

  async initialize(): Promise<void> {
    await Promise.all([this.settingsFile.initialize(), this.styleFile.initialize()])
    this.currentOverrides = this.parse(this.settingsFile.content)
  }

  dispose(): void {
    this.settingsFile.dispose()
    this.styleFile.dispose()
    this.didChange.dispose()
  }

  private parse(text: string): Partial<Settings> {
    const parsed = parseSettingsText(text)
    const resolved = this.resolver.resolveOverrides(parsed.raw)
    reportSettingsProblems(`environments/${this.name}/settings.json`, [
      ...parsed.problems,
      ...resolved.problems
    ])
    return resolved.overrides
  }
}
