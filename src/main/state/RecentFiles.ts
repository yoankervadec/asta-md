import { stat } from 'node:fs/promises'
import { resolve } from 'node:path'
import type { AppStateStore } from './AppStateStore'

/** Enough to find any file worked on lately, few enough to stay a short list. */
const LIMIT = 50

/**
 * Files opened or saved lately, most recent first, kept in the app state. Files
 * that no longer exist are dropped when the list is read.
 *
 * Also tells the OS (`onAdd`), which keeps its own list: the Dock menu and
 * File > Open Recent on macOS, the jump list on Windows.
 */
export class RecentFiles {
  constructor(
    private readonly state: AppStateStore,
    private readonly onAdd: (path: string) => void = () => undefined,
    private readonly limit = LIMIT
  ) {}

  /** Moves a file to the top of the list. */
  add(rawPath: string): void {
    const path = resolve(rawPath)
    const others = this.state.current.recentFiles.filter((p) => p !== path)
    this.state.update({ recentFiles: [path, ...others].slice(0, this.limit) })
    this.onAdd(path)
  }

  remove(rawPath: string): void {
    const path = resolve(rawPath)
    const files = this.state.current.recentFiles
    if (files.includes(path)) this.state.update({ recentFiles: files.filter((p) => p !== path) })
  }

  /** The files that still exist, most recent first. The others are forgotten. */
  async list(): Promise<string[]> {
    const files = this.state.current.recentFiles
    const exists = await Promise.all(files.map(isFile))
    const missing = new Set(files.filter((_path, i) => !exists[i]))
    if (missing.size > 0) {
      // Read again: a file may have been added while checking.
      this.state.update({
        recentFiles: this.state.current.recentFiles.filter((p) => !missing.has(p))
      })
    }
    return files.filter((p) => !missing.has(p))
  }
}

async function isFile(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile()
  } catch {
    return false
  }
}
