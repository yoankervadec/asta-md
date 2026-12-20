/*
 * Heading anchors, as GitHub makes them: "## Getting Started!" is
 * `#getting-started`. The preview gives its headings these ids, and a
 * `[link](#getting-started)` finds its heading by them, in the preview and in
 * the editor alike.
 */

/** Everything but letters, marks, digits, connectors (_), spaces and hyphens goes. */
const REMOVED = /[^\p{L}\p{M}\p{N}\p{Pc} -]/gu

/** A heading's text as an anchor: lower case, punctuation dropped, spaces as hyphens. */
export function slugify(text: string): string {
  return text.trim().toLowerCase().replace(REMOVED, '').replace(/ /g, '-')
}

/**
 * The anchors of one document's headings, in order: a repeated one gets a
 * number ("notes", "notes-1", "notes-2"), so each stays unique.
 */
export class HeadingSlugger {
  private readonly seen = new Map<string, number>()

  slug(text: string): string {
    const base = slugify(text)
    let slug = base
    let count = this.seen.get(base) ?? 0
    while (this.seen.has(slug)) slug = `${base}-${++count}`
    this.seen.set(base, count)
    this.seen.set(slug, this.seen.get(slug) ?? 0)
    return slug
  }
}
