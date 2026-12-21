import { readdir, readFile, stat } from 'node:fs/promises'
import { extname, join } from 'node:path'
import type { LinkableFile, LinkHeading } from '@shared/ipc/contract'
import { markdownHeadings, withAnchors } from '@shared/markdown/headings'
import { isImagePath } from '../protocols/DocumentResourceProtocol'

/*
 * What link suggestions offer, read from disk: the files a document can link
 * to, and the headings of another Markdown file.
 */

const MARKDOWN_EXTENSIONS = new Set(['.md', '.markdown', '.mdown', '.mkd'])

/** Folders never worth suggesting from, besides hidden ones. */
const SKIPPED_FOLDERS = new Set(['node_modules'])

export interface FileListLimits {
  /** Files returned at most. */
  readonly files: number
  /**
   * Folder entries read at most, files and folders alike: a document saved in
   * a large folder (the home folder) stops early instead of reading the disk.
   */
  readonly entries: number
}

const DEFAULT_LIMITS: FileListLimits = { files: 2000, entries: 20_000 }

/** Markdown files larger than this are not read for headings. */
const MAX_HEADINGS_FILE_SIZE = 5 * 1024 * 1024

/**
 * The files in `folder` and below, by path relative to it ("/" separators, not
 * encoded), nearest first: a folder's files, sorted, before its subfolders'.
 * Hidden files and folders are skipped, and so is `exclude` (the document
 * itself). Stops at the limits; folders that cannot be read are skipped.
 */
export async function listLinkableFiles(
  folder: string,
  exclude: string | null,
  limits: FileListLimits = DEFAULT_LIMITS
): Promise<LinkableFile[]> {
  const files: LinkableFile[] = []
  const queue: string[] = ['']
  let entries = 0
  while (queue.length > 0 && files.length < limits.files && entries < limits.entries) {
    const relative = queue.shift() as string
    let children
    try {
      children = await readdir(join(folder, relative), { withFileTypes: true })
    } catch {
      continue
    }
    children.sort((a, b) => a.name.localeCompare(b.name))
    for (const child of children) {
      if (++entries > limits.entries || files.length >= limits.files) break
      if (child.name.startsWith('.')) continue
      const path = relative ? `${relative}/${child.name}` : child.name
      if (child.isDirectory()) {
        if (!SKIPPED_FOLDERS.has(child.name)) queue.push(path)
      } else if (child.isFile() && join(folder, path) !== exclude) {
        files.push({ path, kind: kindOf(child.name) })
      }
    }
  }
  return files
}

function kindOf(name: string): LinkableFile['kind'] {
  if (isMarkdownPath(name)) return 'markdown'
  return isImagePath(name) ? 'image' : 'other'
}

export function isMarkdownPath(path: string): boolean {
  return MARKDOWN_EXTENSIONS.has(extname(path).toLowerCase())
}

/**
 * The headings of a Markdown file, with their anchors as the preview makes
 * them; null when it is not a Markdown file, or cannot be read.
 */
export async function readLinkHeadings(path: string): Promise<LinkHeading[] | null> {
  if (!isMarkdownPath(path)) return null
  try {
    if ((await stat(path)).size > MAX_HEADINGS_FILE_SIZE) return null
    return withAnchors(markdownHeadings(await readFile(path, 'utf8')))
  } catch {
    return null
  }
}
