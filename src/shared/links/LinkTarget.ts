/*
 * Where a link in a document goes, from its destination as written:
 *
 *   [Intro](#getting-started)          a heading of this document
 *   [Site](https://example.com)        the web (also mailto:)
 *   [Next](chapter-2.md#exercises)     a file, relative to the document's
 *   [Scan](</Users/me/scan 1.pdf>)     folder, or absolute; maybe a heading in it
 *
 * Other schemes (javascript:, app links) go nowhere: a document should not be
 * able to launch things by a click.
 */

export type LinkTarget =
  | { readonly kind: 'heading'; readonly fragment: string }
  | { readonly kind: 'web'; readonly url: string }
  | { readonly kind: 'file'; readonly path: string; readonly fragment?: string }

const WEB = /^(https?:|mailto:)/i
const SCHEME = /^[a-z][a-z\d+.-]*:/i
/** "C:\" or "C:/": a Windows path, not a scheme. */
const WINDOWS_DRIVE = /^[a-z]:[\\/]/i

export function parseLinkTarget(destination: string): LinkTarget | undefined {
  const href = destination.trim().replace(/^<(.*)>$/, '$1')
  if (!href) return undefined
  if (href.startsWith('#')) {
    const fragment = decode(href.slice(1))
    return fragment ? { kind: 'heading', fragment } : undefined
  }
  if (WEB.test(href)) return { kind: 'web', url: href }
  if (/^file:/i.test(href)) return fileUrl(href)
  if (SCHEME.test(href) && !WINDOWS_DRIVE.test(href)) return undefined

  const hash = href.indexOf('#')
  const path = decode(hash < 0 ? href : href.slice(0, hash))
  const fragment = hash < 0 ? undefined : decode(href.slice(hash + 1)) || undefined
  if (!path) return undefined
  return fragment ? { kind: 'file', path, fragment } : { kind: 'file', path }
}

function fileUrl(href: string): LinkTarget | undefined {
  try {
    const url = new URL(href)
    // file:///C:/x has the pathname /C:/x on Windows.
    const path = decode(url.pathname).replace(/^\/([a-z]:\/)/i, '$1')
    const fragment = decode(url.hash.slice(1)) || undefined
    return fragment ? { kind: 'file', path, fragment } : { kind: 'file', path }
  } catch {
    return undefined
  }
}

/** Percent-decoding, keeping the text as is when it is not valid encoding. */
function decode(text: string): string {
  try {
    return decodeURIComponent(text)
  } catch {
    return text
  }
}
