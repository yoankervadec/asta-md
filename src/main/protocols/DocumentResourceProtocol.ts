import { net, protocol } from 'electron'
import { extname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { DOCUMENT_RESOURCE_HOST, DOCUMENT_RESOURCE_SCHEME } from '@shared/preview/DocumentResources'

/**
 * What the scheme serves: images, by file extension. Anything else on disk stays
 * out of reach of a document's HTML, which is the user's but may come from anyone.
 */
const SERVED_EXTENSIONS = new Set([
  '.apng',
  '.avif',
  '.bmp',
  '.gif',
  '.ico',
  '.jpeg',
  '.jpg',
  '.png',
  '.svg',
  '.webp'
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
    if (!SERVED_EXTENSIONS.has(extname(path).toLowerCase())) {
      return new Response(null, { status: 403 })
    }
    try {
      // net.fetch reads the file and sets its Content-Type from the extension.
      return await net.fetch(pathToFileURL(path).href)
    } catch {
      return new Response(null, { status: 404 })
    }
  }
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
