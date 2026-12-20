import type { ComponentSource } from '@shared/components/ComponentDefinition'
import { layerComponentSources } from '@shared/components/ComponentSet'
import { ENVIRONMENT_KEY } from '@shared/environments/environments'
import { Emitter, type Disposable } from '@shared/events/Emitter'
import type { EnvironmentInfo, UserStyleSheets } from '@shared/ipc/contract'
import { readFrontMatterValue } from '@shared/markdown/frontMatter'
import type { Settings } from '@shared/settings/schema'
import type { ComponentFolder } from '../components/ComponentFolder'
import type { SettingsService } from '../settings/SettingsService'
import type { UserStyleService } from '../styles/UserStyleService'
import type { Environment } from './Environment'
import type { EnvironmentService } from './EnvironmentService'
import { findFolderEnvironment } from './folderEnvironment'

export interface WindowEnvironmentDeps {
  readonly environments: EnvironmentService
  readonly settings: SettingsService
  readonly styles: UserStyleService
  /** The global components folder. */
  readonly components: ComponentFolder
}

/**
 * Which environment one window's document is in, and what that means for it:
 * the effective settings (global, then the environment's), stylesheets and
 * components.
 *
 * The name comes from the front matter (`env:`, reported by the renderer as the
 * user types) or else from the nearest `.asta.json`. The folder default is read
 * again when the document moves (Save As) and when the window gets focus, so
 * editing `.asta.json` or creating an environment folder elsewhere is picked up
 * without a file watcher on every folder.
 */
export class WindowEnvironment {
  private readonly didChange = new Emitter<void>()
  /** Settings, stylesheets, components or the environment itself changed. */
  readonly onDidChange = this.didChange.event

  private documentName: string | null
  private folderName: string | null = null
  private environment: Environment | undefined
  private environmentSubscription: Disposable | undefined
  private effectiveSettings: Settings
  /** Lookups are async: only the latest one may apply its result. */
  private lookup = 0
  private readonly subscriptions: Disposable[]

  constructor(
    private readonly deps: WindowEnvironmentDeps,
    private filePath: string | null,
    initialContent: string
  ) {
    this.documentName = readFrontMatterValue(initialContent, ENVIRONMENT_KEY) ?? null
    this.effectiveSettings = deps.settings.settings
    this.subscriptions = [
      deps.settings.onDidChange(() => this.recompute()),
      deps.styles.onDidChange(() => this.didChange.fire()),
      deps.components.onDidChange(() => this.didChange.fire())
    ]
  }

  get name(): string | null {
    return this.documentName ?? this.folderName
  }

  get info(): EnvironmentInfo {
    const name = this.name
    return {
      name,
      source: this.documentName ? 'document' : this.folderName ? 'folder' : null,
      exists: name === null || this.environment !== undefined,
      folderDefault: this.folderName
    }
  }

  get settings(): Settings {
    return this.effectiveSettings
  }

  /** editor.css files: global, then the environment's. */
  get editorStyles(): UserStyleSheets {
    return { global: this.deps.styles.current.editor, environment: this.environment?.css ?? '' }
  }

  /** preview.css files: global, then the environment's. */
  get previewStyles(): UserStyleSheets {
    return {
      global: this.deps.styles.current.preview,
      environment: this.environment?.previewCss ?? ''
    }
  }

  get components(): readonly ComponentSource[] {
    return layerComponentSources(this.deps.components.current, this.environment?.components ?? [])
  }

  /** The environment's components folder; undefined without an existing environment. */
  get environmentComponentsPath(): string | undefined {
    return this.environment?.componentsPath
  }

  /** The file of a component this document can use: its environment's first. */
  componentPath(name: string): string | undefined {
    return this.environment?.componentPath(name) ?? this.deps.components.pathOf(name)
  }

  setDocumentName(name: string | null): Promise<void> {
    if (name === this.documentName) return Promise.resolve()
    this.documentName = name
    return this.refresh()
  }

  setFilePath(filePath: string | null): Promise<void> {
    this.filePath = filePath
    return this.refresh()
  }

  /** Looks up the folder default and the environment again. */
  async refresh(): Promise<void> {
    const lookup = ++this.lookup
    const folderName = this.filePath ? await findFolderEnvironment(this.filePath) : null
    const name = this.documentName ?? folderName
    const environment = name ? await this.deps.environments.get(name) : undefined
    if (lookup !== this.lookup) return // A newer lookup started meanwhile.

    const before = this.info
    this.folderName = folderName
    if (environment !== this.environment) {
      this.environmentSubscription?.()
      this.environment = environment
      this.environmentSubscription = environment?.onDidChange(() => this.recompute())
      this.recompute()
      return
    }
    const after = this.info
    if (
      before.name !== after.name ||
      before.source !== after.source ||
      before.folderDefault !== after.folderDefault
    ) {
      this.didChange.fire()
    }
  }

  dispose(): void {
    this.lookup += 1
    this.environmentSubscription?.()
    for (const dispose of this.subscriptions) dispose()
    this.didChange.dispose()
  }

  private recompute(): void {
    this.effectiveSettings = { ...this.deps.settings.settings, ...this.environment?.overrides }
    this.didChange.fire()
  }
}
