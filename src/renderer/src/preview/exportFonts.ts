/*
 * Fonts in an export: stylesheets load fonts by URL (KaTeX's, beside its
 * stylesheet in the app), which a standalone page cannot reach. The fonts the
 * page used are embedded, as data: URLs; the others keep their URLs, never
 * loaded since nothing uses them.
 */

/** An @font-face rule, as read from the page's stylesheets. */
export interface FontFaceSource {
  /** `font-family`, as written (quotes and all). */
  readonly family: string
  /** `src`, as the browser writes it: `url("a.woff2") format("woff2"), url(...)...`. */
  readonly src: string
  /** What the rule's relative URLs are relative to: its stylesheet's URL. */
  readonly base: string
}

/** A font to embed: the `url(...)` as written in the CSS, and the URL it loads. */
export interface FontToEmbed {
  readonly token: string
  readonly url: string
}

const URL_TOKEN = /url\(\s*(["']?)([^"')]+)\1\s*\)(\s*format\(\s*["']?([\w-]+)["']?\s*\))?/g

/**
 * The fonts to embed: of each face of a family the page used, one source, the
 * WOFF2 one if it has one (every browser reads it, and it is the smallest),
 * else its first. Each URL once.
 */
export function fontsToEmbed(
  faces: readonly FontFaceSource[],
  usedFamilies: ReadonlySet<string>
): FontToEmbed[] {
  const fonts = new Map<string, FontToEmbed>()
  for (const face of faces) {
    if (!usedFamilies.has(unquote(face.family))) continue
    const sources = [...face.src.matchAll(URL_TOKEN)].filter((match) => !/^data:/i.test(match[2]))
    const chosen =
      sources.find((match) => match[4]?.toLowerCase() === 'woff2' || /\.woff2$/i.test(match[2])) ??
      sources[0]
    if (!chosen) continue
    const token = chosen[0].slice(0, chosen[0].indexOf(')') + 1)
    let url: string
    try {
      url = new URL(chosen[2], face.base).href
    } catch {
      continue
    }
    fonts.set(token, { token, url })
  }
  return [...fonts.values()]
}

/** A family name without its quotes, as FontFace.family gives it. */
export function unquote(family: string): string {
  return family.trim().replace(/^(["'])(.*)\1$/, '$2')
}

/** The CSS with each embedded font's `url(...)` replaced by its data. */
export function embedFonts(css: string, embedded: ReadonlyMap<string, string>): string {
  let result = css
  for (const [token, data] of embedded) result = result.split(token).join(`url("${data}")`)
  return result
}
