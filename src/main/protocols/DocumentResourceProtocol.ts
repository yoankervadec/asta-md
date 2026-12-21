import { net, protocol } from 'electron'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { DOCUMENT_RESOURCE_HOST, DOCUMENT_RESOURCE_SCHEME } from '@shared/preview/DocumentResources'

/**
 * What the scheme serves: images, by file extension, with their MIME type.
 * Anything else on disk stays out of reach of a document's HTML, which is the
 * user's but may come from anyone.
 */
const IMAGE_TYPES = new Map([
  ['.apng', 'image/apng'],
  ['.avif', 'image/avif'],
  ['.bmp', 'image/bmp'],
  ['.gif', 'image/gif'],
  ['.ico', 'image/x-icon'],
  ['.jpeg', 'image/jpeg'],
  ['.jpg', 'image/jpeg'],
  ['.png', 'image/png'],
  ['.svg', 'image/svg+xml'],
  ['.webp', 'image/webp']
])

/**
 * Serves `asta-resource:` URLs (see DocumentResources): the files a document's
 * preview shows, such as `![](figure.png)`, read from disk.
 *
 * Two steps, because Electron needs the scheme declared before the app is ready
 * and handled after.
 */
export class DocumentResourceProtocol {
  /** Call before the app is ready. */
  static registerScheme(): void {
    protocol.registerSchemesAsPrivileged([
      {
        scheme: DOCUMENT_RESOURCE_SCHEME,
        // Standard: URLs have a host and a path, so relative links resolve against
        // them. Secure: treated like https, so no mixed-content blocking.
        privileges: { standard: true, secure: true }
      }
    ])
  }

  /** Call once the app is ready. */
  static handle(): void {
    protocol.handle(DOCUMENT_RESOURCE_SCHEME, (request) => DocumentResourceProtocol.serve(request))
  }

  private static async serve(request: Request): Promise<Response> {
    const path = filePathOf(request.url)
    if (path === null) return new Response(null, { status: 400 })
    if (!imageTypeOf(path)) return new Response(null, { status: 403 })
    try {
      // net.fetch reads the file and sets its Content-Type from the extension.
      return await net.fetch(pathToFileURL(path).href)
    } catch {
      return new Response(null, { status: 404 })
    }
  }
}

/**
 * The image an `asta-resource:` URL names, as a data: URL (to embed it in an
 * export); null for a URL that names no image, or one that cannot be read.
 */
export async function readImageAsDataUrl(resourceUrl: string): Promise<string | null> {
  const path = filePathOf(resourceUrl)
  const type = path === null ? undefined : imageTypeOf(path)
  if (path === null || !type) return null
  try {
    return `data:${type};base64,${(await readFile(path)).toString('base64')}`
  } catch {
    return null
  }
}

function imageTypeOf(path: string): string | undefined {
  return IMAGE_TYPES.get(extname(path).toLowerCase())
}

/** Whether a file is an image the preview can show, by its extension. */
export function isImagePath(path: string): boolean {
  return imageTypeOf(path) !== undefined
}

/** The file an `asta-resource:` URL names; null if it names none. */
export function filePathOf(resourceUrl: string): string | null {
  try {
    const url = new URL(resourceUrl)
    if (url.host !== DOCUMENT_RESOURCE_HOST) return null
    // The path is the one of a file: URL, so Node turns it into a path for this OS.
    return fileURLToPath(`file://${url.pathname}`)
  } catch {
    return null
  }
}
