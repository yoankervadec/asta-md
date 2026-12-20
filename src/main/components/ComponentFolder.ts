import { watch, type FSWatcher } from 'node:fs'
import { mkdir, readdir, readFile } from 'node:fs/promises'
import { basename, dirname, extname, join } from 'node:path'
import {
  ComponentDefinition,
  componentFileInfo,
  type ComponentSource
} from '@shared/components/ComponentDefinition'
import { Emitter } from '@shared/events/Emitter'

const RELOAD_DELAY_MS = 100
const COMPONENT_EXTENSIONS = new Set(['.md', '.html'])

/**
 * A `components/` folder (the global one, or an environment's): one file per
 * component, read and reloaded live.
 *
 * The folder may not exist yet. Besides the folder itself, its parent is watched,
 * so creating, deleting or renaming the folder is picked up too. Problems in a
 * file are reported in the terminal when its text changes, like settings.json's;
 * the component is still sent, and works without the faulty part.
 */
export class ComponentFolder {
  private readonly didChange = new Emitter<void>()
  readonly onDidChange = this.didChange.event

  private sources: readonly ComponentSource[] = []
  /** Component name -> file name, for the components in `sources`. */
  private fileNames = new Map<string, string>()
  private folderWatcher: FSWatcher | undefined
  private parentWatcher: FSWatcher | undefined
  private reloadTimer: NodeJS.Timeout | undefined
  private disposed = false

  /**
   * @param label How the folder is named in reports ("components",
   *   "environments/lecture/components").
   * @param create Create the folder if missing (the global one, so users find it).
   */
  constructor(
    readonly directory: string,
    private readonly label: string,
    private readonly create = false
  ) {}

  /** The components found, sorted by name. */
  get current(): readonly ComponentSource[] {
    return this.sources
  }

  /** Path of the file defining this component, if the folder has one. */
  pathOf(name: string): string | undefined {
    const fileName = this.fileNames.get(name)
    return fileName && join(this.directory, fileName)
  }

  async initialize(): Promise<void> {
    if (this.create) await mkdir(this.directory, { recursive: true })
    this.watchParent()
    await this.reload()
  }

  dispose(): void {
    this.disposed = true
    clearTimeout(this.reloadTimer)
    this.folderWatcher?.close()
    this.parentWatcher?.close()
    this.didChange.dispose()
  }

  private watchParent(): void {
    const name = basename(this.directory)
    try {
      this.parentWatcher = watch(dirname(this.directory), (_event, changed) => {
        if (changed === name) this.scheduleReload()
      })
      this.parentWatcher.on('error', (error) => this.warn(error.message))
    } catch (error) {
      this.warn((error as Error).message) // E.g. the environment folder was just deleted.
    }
  }

  /**
   * Watches the folder while it exists; after it is deleted, waits for the parent to see it again.
   * Called before listing the folder, so a file added between the listing and the watch is not missed.
   */
  private watchFolder(): void {
    if (this.folderWatcher) return
    try {
      this.folderWatcher = watch(this.directory, () => this.scheduleReload())
      this.folderWatcher.on('error', () => {
        this.unwatchFolder()
        this.scheduleReload()
      })
    } catch {
      // No folder (yet): the parent watcher will tell when it appears.
    }
  }

  private unwatchFolder(): void {
    this.folderWatcher?.close()
    this.folderWatcher = undefined
  }

  private scheduleReload(): void {
    clearTimeout(this.reloadTimer)
    this.reloadTimer = setTimeout(() => void this.reload(), RELOAD_DELAY_MS)
  }

  private async reload(): Promise<void> {
    if (this.disposed) return
    this.watchFolder()
    const files = await this.list()
    if (this.disposed) return
    if (files === undefined) this.unwatchFolder()
    const { sources, fileNames } = await this.read(files ?? [])
    if (this.disposed) return
    this.fileNames = fileNames
    if (sameSources(sources, this.sources)) return
    this.reportProblems(sources)
    this.sources = sources
    this.didChange.fire()
  }

  /** File names in the folder; undefined when there is no folder. */
  private async list(): Promise<string[] | undefined> {
    try {
      const entries = await readdir(this.directory, { withFileTypes: true })
      return entries.filter((e) => e.isFile()).map((e) => e.name)
    } catch {
      return undefined
    }
  }

  private async read(
    files: readonly string[]
  ): Promise<{ sources: ComponentSource[]; fileNames: Map<string, string> }> {
    const byName = new Map<string, ComponentSource>()
    const fileNames = new Map<string, string>()
    // Sorted, so that when Name.md and Name.html both exist the choice is stable.
    for (const file of [...files].sort()) {
      const info = componentFileInfo(file)
      if (!info) {
        if (COMPONENT_EXTENSIONS.has(extname(file).toLowerCase()) && !file.startsWith('.')) {
          this.warn(`${file}: a component's name starts with a capital letter (Header.md).`)
        }
        continue
      }
      if (byName.has(info.name)) {
        this.warn(`${file}: ignored, another file already defines <${info.name}>.`)
        continue
      }
      try {
        const text = await readFile(join(this.directory, file), 'utf8')
        byName.set(info.name, { ...info, text })
        fileNames.set(info.name, file)
      } catch {
        // Deleted while reading: the next reload settles it.
      }
    }
    const sources = [...byName.values()].sort((a, b) => a.name.localeCompare(b.name))
    return { sources, fileNames }
  }

  /** Only for files whose text changed, so an untouched file is not reported again. */
  private reportProblems(sources: readonly ComponentSource[]): void {
    const before = new Map(this.sources.map((s) => [s.name, s.text]))
    for (const source of sources) {
      if (before.get(source.name) === source.text) continue
      const { problems } = ComponentDefinition.parse(source.name, source.language, source.text)
      for (const problem of problems) this.warn(`${source.name}: ${problem}`)
    }
  }

  private warn(message: string): void {
    console.warn(`[components] ${this.label}: ${message}`)
  }
}

function sameSources(a: readonly ComponentSource[], b: readonly ComponentSource[]): boolean {
  return (
    a.length === b.length &&
    a.every((s, i) => s.name === b[i].name && s.language === b[i].language && s.text === b[i].text)
  )
}
