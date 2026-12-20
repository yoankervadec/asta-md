import { join } from 'node:path'
import { Emitter } from '@shared/events/Emitter'
import type { Settings } from '@shared/settings/schema'
import { SettingsResolver } from '@shared/settings/SettingsResolver'
import type { ComponentSource } from '@shared/components/ComponentDefinition'
import { ComponentFolder } from '../components/ComponentFolder'
import { WatchedTextFile } from '../files/WatchedTextFile'
import { parseSettingsText, reportSettingsProblems } from '../settings/parseSettingsText'

/**
 * One environment: a folder holding a settings.json (overrides on top of the
 * global settings), an editor.css and a preview.css (each added after the global
 * one) and a components/ folder (replacing global components of the same name).
 * All are optional and reload live.
 */
export class Environment {
  private readonly resolver = new SettingsResolver()
  private readonly settingsFile: WatchedTextFile
  private readonly styleFile: WatchedTextFile
  private readonly previewStyleFile: WatchedTextFile
  private readonly componentFolder: ComponentFolder
  private readonly didChange = new Emitter<void>()
  readonly onDidChange = this.didChange.event

  private currentOverrides: Partial<Settings> = {}

  constructor(
    readonly name: string,
    readonly directory: string
  ) {
    this.settingsFile = new WatchedTextFile(join(directory, 'settings.json'), null)
    this.styleFile = new WatchedTextFile(join(directory, 'editor.css'), null)
    this.previewStyleFile = new WatchedTextFile(join(directory, 'preview.css'), null)
    this.settingsFile.onDidChange((text) => {
      this.currentOverrides = this.parse(text)
      this.didChange.fire()
    })
    this.styleFile.onDidChange(() => this.didChange.fire())
    this.previewStyleFile.onDidChange(() => this.didChange.fire())
    this.componentFolder = new ComponentFolder(
      join(directory, 'components'),
      `environments/${name}/components`
    )
    this.componentFolder.onDidChange(() => this.didChange.fire())
  }

  get settingsPath(): string {
    return this.settingsFile.filePath
  }

  get stylePath(): string {
    return this.styleFile.filePath
  }

  get previewStylePath(): string {
    return this.previewStyleFile.filePath
  }

  /** The settings this environment changes, all valid. */
  get overrides(): Partial<Settings> {
    return this.currentOverrides
  }

  /** The environment's editor.css. */
  get css(): string {
    return this.styleFile.content
  }

  /** The environment's preview.css. */
  get previewCss(): string {
    return this.previewStyleFile.content
  }

  get components(): readonly ComponentSource[] {
    return this.componentFolder.current
  }

  get componentsPath(): string {
    return this.componentFolder.directory
  }

  componentPath(name: string): string | undefined {
    return this.componentFolder.pathOf(name)
  }

  async initialize(): Promise<void> {
    await Promise.all([
      this.settingsFile.initialize(),
      this.styleFile.initialize(),
      this.previewStyleFile.initialize(),
      this.componentFolder.initialize()
    ])
    this.currentOverrides = this.parse(this.settingsFile.content)
  }

  dispose(): void {
    this.settingsFile.dispose()
    this.styleFile.dispose()
    this.previewStyleFile.dispose()
    this.componentFolder.dispose()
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
