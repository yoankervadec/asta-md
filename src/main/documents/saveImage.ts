import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import type { ImageFile } from '@shared/ipc/contract'

/** Extensions for the image types a clipboard or a drop gives. */
const EXTENSIONS: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/gif': '.gif',
  'image/webp': '.webp',
  'image/svg+xml': '.svg',
  'image/tiff': '.tiff',
  'image/heic': '.heic',
  'image/bmp': '.bmp'
}

/** The name a pasted screenshot comes with: replaced by a dated one. */
const GENERIC_NAME = /^image\.\w+$/i

/**
 * Saves an image pasted or dropped into a document, in `folder` (relative to
 * the document's folder, or absolute; empty: the document's folder itself),
 * and returns the path to write in the link: relative to the document, with
 * forward slashes and spaces encoded. A name already taken gets a number
 * ("photo-1.png"): nothing is ever overwritten.
 */
export async function saveImage(
  documentPath: string,
  folder: string,
  image: ImageFile,
  now = new Date()
): Promise<string> {
  const documentFolder = dirname(documentPath)
  const target = isAbsolute(folder) ? folder : resolve(documentFolder, folder)
  await mkdir(target, { recursive: true })

  const { stem, extension } = fileName(image, now)
  for (let n = 0; ; n++) {
    const path = join(target, n === 0 ? `${stem}${extension}` : `${stem}-${n}${extension}`)
    try {
      // "wx": fails if the file exists, so two pastes never take the same name.
      await writeFile(path, image.data, { flag: 'wx' })
      return linkPath(relative(documentFolder, path))
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
    }
  }
}

/** A safe file name: the image's own, or "pasted-<date>" for a screenshot. */
export function fileName(image: ImageFile, now: Date): { stem: string; extension: string } {
  const extension = (extname(image.name) || EXTENSIONS[image.type] || '.png').toLowerCase()
  const own = image.name.slice(0, image.name.length - extname(image.name).length)
  const stem =
    !image.name || GENERIC_NAME.test(image.name)
      ? `pasted-${timestamp(now)}`
      : own.replace(/[^\p{L}\p{N}._-]+/gu, '-').replace(/^-+|-+$/g, '') || 'image'
  return { stem, extension }
}

/** "2026-12-20-153012", in local time. */
function timestamp(date: Date): string {
  const two = (n: number): string => String(n).padStart(2, '0')
  return (
    `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}-` +
    `${two(date.getHours())}${two(date.getMinutes())}${two(date.getSeconds())}`
  )
}

/** A relative file path as a link destination: "/" separators, each part encoded. */
function linkPath(path: string): string {
  return path.split(sep).map(encodeURIComponent).join('/')
}
