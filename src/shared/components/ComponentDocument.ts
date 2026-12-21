import { splitFrontMatter } from '../markdown/frontMatter'
import type { ComponentAttribute, ComponentCall } from './ComponentCall'
import type { ComponentDefinition, ComponentParam } from './ComponentDefinition'
import { ComponentCallParser } from './ComponentCallParser'
import type { ComponentProblem } from './ComponentProblem'
import type { ComponentSet } from './ComponentSet'

/*
 * The calls of a whole document, for the editor: diagnostics, and which call the
 * cursor is on. Unlike the expander, this looks inside children too (with their
 * offsets in the document), and never into the front matter.
 */

export interface DocumentCalls {
  /** Every call, nested ones included, in document order, with document offsets. */
  readonly calls: readonly ComponentCall[]
  /** Malformed or unclosed tags. */
  readonly problems: readonly ComponentProblem[]
}

export function scanDocument(text: string, parser = new ComponentCallParser()): DocumentCalls {
  const { body, bodyFrom } = splitFrontMatter(text)
  const calls: ComponentCall[] = []
  const problems: ComponentProblem[] = []
  const visit = (markdown: string, offset: number): void => {
    const scan = parser.findInMarkdown(markdown)
    problems.push(...scan.problems.map((p) => ({ ...p, from: p.from + offset, to: p.to + offset })))
    for (const call of scan.calls) {
      calls.push(shiftCall(call, offset))
      if (call.children) visit(call.children.text, offset + call.children.from)
    }
  }
  visit(body, bodyFrom)
  calls.sort((a, b) => a.from - b.from)
  return { calls, problems }
}

/**
 * What the editor underlines. A malformed tag is only reported for a known
 * component: `List<String>` in prose is not a mistake.
 */
export function checkDocument(
  text: string,
  components: ComponentSet,
  parser = new ComponentCallParser()
): ComponentProblem[] {
  const { calls, problems } = scanDocument(text, parser)
  const tagProblems = problems.filter((p) => p.component && components.get(p.component))
  return [...tagProblems, ...calls.flatMap((call) => components.check(call))].sort(
    (a, b) => a.from - b.from
  )
}

/** The innermost call whose opening tag holds `position` (the tag, not its children). */
export function callAt(
  calls: readonly ComponentCall[],
  position: number
): ComponentCall | undefined {
  let found: ComponentCall | undefined
  for (const call of calls) {
    const tagEnd = call.children ? call.children.from : call.to
    if (position >= call.from && position <= tagEnd) found = call
  }
  return found
}

/** What a hover over a call shows: the component, or one of its parameters. */
export interface ComponentHover {
  /** The hovered text: the name in the opening tag, or an attribute. */
  readonly from: number
  readonly to: number
  readonly definition: ComponentDefinition
  /** Set over an attribute the component defines. */
  readonly param?: ComponentParam
}

/**
 * What is under `position`: the name of a known component's opening tag, or an
 * attribute of one. Nothing over an unknown component (its diagnostic says why),
 * over an attribute it does not define, or in children (their own calls answer).
 */
export function hoverAt(
  calls: readonly ComponentCall[],
  components: ComponentSet,
  position: number
): ComponentHover | undefined {
  const call = callAt(calls, position)
  const definition = call && components.get(call.name)
  if (!call || !definition) return undefined
  if (position >= call.nameFrom && position <= call.nameTo) {
    return { from: call.nameFrom, to: call.nameTo, definition }
  }
  const attribute = call.attributes.find((a) => position >= a.from && position <= a.to)
  const param = attribute && definition.params.get(attribute.name)
  if (!attribute || !param) return undefined
  return { from: attribute.from, to: attribute.to, definition, param }
}

/** What can be completed at the cursor, from the text before it. */
export type CompletionContext =
  /** After `<` or `<Na`: a component name, replacing from `from`. */
  | { readonly kind: 'name'; readonly from: number }
  /** In an opening tag, between attributes: an attribute name, replacing from `from`. */
  | {
      readonly kind: 'attribute'
      readonly from: number
      readonly component: string
      /** Attribute names already typed before the cursor. */
      readonly given: readonly string[]
    }

/** Long enough for any real tag; past this, completion just stops. */
const MAX_TAG_LENGTH = 2000
const NAME_CONTEXT = /^<([A-Z][A-Za-z0-9_]*)?$/
/** One attribute with the whitespace before it: `title="x"`, `n=4`, `compact`. */
const ATTRIBUTE = /\s+([A-Za-z_:][\w:.-]*)(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?/.source
/** `<Name`, complete attributes, whitespace, then the attribute name being typed (maybe empty). */
const ATTRIBUTE_CONTEXT = new RegExp(
  String.raw`^<(?<component>[A-Z][A-Za-z0-9_]*)(?<attributes>(?:${ATTRIBUTE})*)\s+(?<typed>[A-Za-z_:][\w:.-]*)?$`
)
const ATTRIBUTES = new RegExp(ATTRIBUTE, 'g')

/**
 * @param before The text before the cursor (a line or a few is enough).
 * @param offset The document offset where `before` starts.
 */
export function completionContextAt(before: string, offset: number): CompletionContext | undefined {
  const start = before.lastIndexOf('<')
  if (start < 0 || before.length - start > MAX_TAG_LENGTH) return undefined
  const tag = before.slice(start)
  if (NAME_CONTEXT.test(tag)) return { kind: 'name', from: offset + start + 1 }

  const groups = ATTRIBUTE_CONTEXT.exec(tag)?.groups
  if (!groups) return undefined
  const typed = groups.typed ?? ''
  const given = [...groups.attributes.matchAll(ATTRIBUTES)].map((m) => m[1])
  return {
    kind: 'attribute',
    from: offset + before.length - typed.length,
    component: groups.component,
    given
  }
}

/** `<Name` and complete attributes, then maybe whitespace: an opening tag `>` would end. */
const OPENING_TAG = new RegExp(String.raw`^<([A-Z][A-Za-z0-9_]*)(?:${ATTRIBUTE})*\s*$`)

/**
 * The component whose opening tag `>` would close, typed right after `before`
 * (the text before the cursor): `<Callout title="x"` gives "Callout". Nothing
 * after `/` (a self-closing tag), for HTML (lower case) or outside a tag.
 */
export function openingTagBefore(before: string): string | undefined {
  const start = before.lastIndexOf('<')
  if (start < 0 || before.length - start > MAX_TAG_LENGTH || before.endsWith('/')) return undefined
  return OPENING_TAG.exec(before.slice(start))?.[1]
}

function shiftCall(call: ComponentCall, offset: number): ComponentCall {
  if (offset === 0) return call
  const shift = <T extends { from: number; to: number }>(range: T): T => ({
    ...range,
    from: range.from + offset,
    to: range.to + offset
  })
  return {
    ...shift(call),
    nameFrom: call.nameFrom + offset,
    nameTo: call.nameTo + offset,
    attributes: call.attributes.map((a): ComponentAttribute => shift(a)),
    children: call.children && shift(call.children)
  }
}
