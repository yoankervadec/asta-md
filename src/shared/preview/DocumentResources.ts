/**
 * The URL scheme through which the preview loads files from disk (images next to
 * the document). The page itself comes from the bundle or the dev server, so a
 * relative `figure.png` would otherwise point there, not to the document's folder.
 *
 * A URL is `asta-resource://local/<absolute path, as in a file: URL>`, such as
 * `asta-resource://local/Users/me/notes/figure.png` or
 * `asta-resource://local/C:/notes/figure.png`. Main serves it (DocumentResourceProtocol).
 */
export const DOCUMENT_RESOURCE_SCHEME = 'asta-resource'
export const DOCUMENT_RESOURCE_HOST = 'local'

/** Links that already say where they are, and load as they are. */
const LOADS_AS_IS = /^(https?|data):/i
/** Any other scheme (`mailto:`, `javascript:`...): not a file, left alone. */
const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:/i

/**
 * Where the files a document refers to are: its folder. Turns the `src` of an
 * image as written in the document into the URL the preview loads.
 *
 * A new document has no folder yet: its relative links are left as they are
 * (and do not load) until it is saved.
 */
export class DocumentResources {
  /** The document's folder, as an `asta-resource:` URL ending in `/`; null without one. */
  private readonly base: string | null

  constructor(documentPath: string | null) {
    this.base = documentPath === null ? null : folderUrlOf(documentPath)
  }

  /**
   * The URL to load for `src`:
   * - web and data URLs: unchanged;
   * - `file:` URLs: the same file, through the resource scheme;
   * - relative and absolute paths: resolved against the document's folder,
   *   so `figure.png`, `../images/figure.png` and `/Users/me/figure.png` all work.
   */
  resolve(src: string): string {
    const trimmed = src.trim()
    if (trimmed === '' || LOADS_AS_IS.test(trimmed)) return src
    if (/^file:/i.test(trimmed)) return fileUrlToResource(trimmed) ?? src
    if (HAS_SCHEME.test(trimmed) || trimmed.startsWith('//')) return src
    if (this.base === null) return src
    try {
      return new URL(trimmed, this.base).href
    } catch {
      return src
    }
  }
}

/**
 * The folder of an absolute path (POSIX or Windows), as a resource URL. Null for
 * a path it cannot place, such as a Windows network path (\\server\share).
 */
export function folderUrlOf(documentPath: string): string | null {
  const parts = documentPath.split(/[\\/]/)
  parts.pop() // The file name.
  const windowsDrive = /^[a-zA-Z]:$/.test(parts[0] ?? '')
  if (!windowsDrive && parts[0] !== '') return null // Relative, or a network path.
  if (!windowsDrive) parts.shift() // The empty part before the leading "/".
  if (parts.some((part) => part === '')) return null // A network path, or "//" inside.
  // Each folder name is percent-encoded, so "#", "?" or "%" in it are not read as
  // URL syntax; a drive letter keeps its ":", as in a file: URL.
  const folders = parts.map((part, index) =>
    index === 0 && windowsDrive ? part : encodeURIComponent(part)
  )
  return `${DOCUMENT_RESOURCE_SCHEME}://${DOCUMENT_RESOURCE_HOST}/${folders.map((name) => `${name}/`).join('')}`
}

function fileUrlToResource(fileUrl: string): string | null {
  try {
    const url = new URL(fileUrl)
    if (url.host !== '') return null // file://server/share: a network path.
    return `${DOCUMENT_RESOURCE_SCHEME}://${DOCUMENT_RESOURCE_HOST}${url.pathname}`
  } catch {
    return null
  }
}
