/*
 * A component's body: text with `{{ name }}` slots.
 *
 *   <h1>{{ title }}</h1>  <p>{{ doc.author }}</p>  <div>{{ children }}</div>
 *
 * Deliberately tiny: a slot is a dotted path and nothing else (no expressions, no
 * conditions, no loops). What a path means and how its value is escaped is the
 * caller's business, so the template knows nothing about parameters or HTML.
 */

const SLOT = /\{\{\s*([A-Za-z_][\w-]*(?:\.[A-Za-z_][\w-]*)*)\s*\}\}/g

type Part = { readonly text: string } | { readonly path: readonly string[] }

/** Looks up a slot's value; undefined when the path means nothing. */
export type SlotResolver = (path: readonly string[]) => string | undefined

export interface TemplateOutput {
  readonly text: string
  /** Paths that the resolver did not know, each once, as written ("doc.title"). */
  readonly unknown: readonly string[]
}

export class Template {
  private readonly parts: readonly Part[]

  constructor(readonly source: string) {
    const parts: Part[] = []
    let last = 0
    for (const match of source.matchAll(SLOT)) {
      if (match.index > last) parts.push({ text: source.slice(last, match.index) })
      parts.push({ path: match[1].split('.') })
      last = match.index + match[0].length
    }
    if (last < source.length) parts.push({ text: source.slice(last) })
    this.parts = parts
  }

  /** Every slot path used, each once, as written ("doc.title"). */
  get slots(): readonly string[] {
    const paths = this.parts.flatMap((part) => ('path' in part ? [part.path.join('.')] : []))
    return [...new Set(paths)]
  }

  /** Fills the slots. A slot the resolver does not know becomes empty. */
  render(resolve: SlotResolver): TemplateOutput {
    const unknown = new Set<string>()
    let text = ''
    for (const part of this.parts) {
      if ('text' in part) {
        text += part.text
        continue
      }
      const value = resolve(part.path)
      if (value === undefined) unknown.add(part.path.join('.'))
      else text += value
    }
    return { text, unknown: [...unknown] }
  }
}
