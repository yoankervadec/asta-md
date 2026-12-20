import { shell } from 'electron'
import { stat } from 'node:fs/promises'
import { dirname, extname, isAbsolute, resolve } from 'node:path'
import { parseLinkTarget } from '@shared/links/LinkTarget'
import type { DocumentWindow } from '../windows/DocumentWindow'

/** Files Asta opens itself; anything else opens in its own app. */
const ASTA_EXTENSIONS = new Set([
  '.md',
  '.markdown',
  '.mdown',
  '.mkd',
  '.txt',
  '.json',
  '.jsonc',
  '.css'
])

export interface LinkOpenerDeps {
  /** Opens a file in a document window (or brings its window to the front). */
  readonly openFile: (path: string) => Promise<DocumentWindow | undefined>
}

/**
 * Follows a link of a document, clicked in its editor or its preview (the
 * page handles links to its own headings itself):
 * - web links open in the browser;
 * - a file, relative to the document's folder, opens in Asta when Asta edits
 *   that kind of file, at the heading the link names if any; other files and
 *   folders open in their own app (Finder for a folder).
 * A link to nothing (a missing file, a relative link in a document never saved)
 * beeps.
 */
export class LinkOpener {
  constructor(private readonly deps: LinkOpenerDeps) {}

  async open(href: string, from: DocumentWindow): Promise<void> {
    const target = parseLinkTarget(href)
    if (!target || target.kind === 'heading') return
    if (target.kind === 'web') return shell.openExternal(target.url)

    const path = this.resolve(target.path, from)
    const kind = path && (await kindOf(path))
    if (!path || !kind) return shell.beep()
    if (kind === 'file' && ASTA_EXTENSIONS.has(extname(path).toLowerCase())) {
      const window = await this.deps.openFile(path)
      if (window && target.fragment) window.revealHeading(target.fragment)
      return
    }
    const error = await shell.openPath(path)
    if (error) shell.beep()
  }

  /** Relative to the document's folder; undefined for a document never saved. */
  private resolve(path: string, from: DocumentWindow): string | undefined {
    if (isAbsolute(path)) return path
    return from.path ? resolve(dirname(from.path), path) : undefined
  }
}

async function kindOf(path: string): Promise<'file' | 'folder' | undefined> {
  try {
    return (await stat(path)).isDirectory() ? 'folder' : 'file'
  } catch {
    return undefined
  }
}
