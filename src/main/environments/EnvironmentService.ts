import { mkdir, readdir, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { isValidEnvironmentName } from '@shared/environments/environments'
import { Environment } from './Environment'
import {
  ENVIRONMENT_CSS_TEMPLATE,
  ENVIRONMENT_PREVIEW_CSS_TEMPLATE,
  environmentSettingsTemplate
} from './templates'

/**
 * The environments folder (next to settings.json): one subfolder per environment.
 *
 * Environments are loaded on first use and shared by every window that uses them.
 * A name with no folder is not remembered, so creating the folder later (by hand
 * or with a command) is picked up the next time a window looks it up.
 */
export class EnvironmentService {
  private readonly loaded = new Map<string, Promise<Environment>>()

  constructor(readonly directory: string) {}

  /** Names of the existing environments, sorted. */
  async list(): Promise<string[]> {
    try {
      const entries = await readdir(this.directory, { withFileTypes: true })
      return entries
        .filter((e) => e.isDirectory() && isValidEnvironmentName(e.name))
        .map((e) => e.name)
        .sort((a, b) => a.localeCompare(b))
    } catch {
      return [] // No environments folder yet.
    }
  }

  /** The environment with this name, or undefined if it does not exist. */
  async get(name: string): Promise<Environment | undefined> {
    const cached = this.loaded.get(name)
    if (cached) return cached
    if (!isValidEnvironmentName(name) || !(await this.folderExists(name))) return undefined
    return this.load(name)
  }

  /** Creates the environment's folder and starter files; keeps existing ones. */
  async create(name: string): Promise<Environment> {
    if (!isValidEnvironmentName(name)) throw new Error(`Invalid environment name "${name}"`)
    const directory = this.directoryOf(name)
    await mkdir(join(directory, 'components'), { recursive: true })
    // 'wx' never overwrites a file the user already has.
    const keep = (): undefined => undefined
    await Promise.all([
      writeFile(join(directory, 'settings.json'), environmentSettingsTemplate(name), {
        flag: 'wx'
      }).catch(keep),
      writeFile(join(directory, 'editor.css'), ENVIRONMENT_CSS_TEMPLATE, { flag: 'wx' }).catch(
        keep
      ),
      writeFile(join(directory, 'preview.css'), ENVIRONMENT_PREVIEW_CSS_TEMPLATE, {
        flag: 'wx'
      }).catch(keep)
    ])
    return this.loaded.get(name) ?? this.load(name)
  }

  dispose(): void {
    for (const environment of this.loaded.values()) {
      void environment.then((e) => e.dispose())
    }
    this.loaded.clear()
  }

  private load(name: string): Promise<Environment> {
    const environment = new Environment(name, this.directoryOf(name))
    const ready = environment.initialize().then(() => environment)
    this.loaded.set(name, ready)
    return ready
  }

  private directoryOf(name: string): string {
    return join(this.directory, name)
  }

  private async folderExists(name: string): Promise<boolean> {
    try {
      return (await stat(this.directoryOf(name))).isDirectory()
    } catch {
      return false
    }
  }
}
