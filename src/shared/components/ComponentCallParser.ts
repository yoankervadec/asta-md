import { markdownParser } from '../markdown/parser'
import type { ComponentAttribute, ComponentCall } from './ComponentCall'
import type { ComponentProblem } from './ComponentProblem'

/*
 * Finds component calls in a text:
 *
 *   <Header title="Week 3" date='2026-01-12' compact />
 *
 *   <Exercise level="2">
 *   Compute the **entropy**.
 *   </Exercise>
 *
 * A tag whose name starts with a capital is a component; lowercase tags are HTML
 * and are left alone. Only the outermost calls are returned: calls inside another
 * call's children are found when those children are read in turn.
 *
 * In Markdown, calls inside code (fenced, indented, inline) and HTML comments are
 * ignored, using the same parser as the editor and the formatter. In HTML (a
 * component's own output) every tag counts.
 */

export interface CallScan {
  readonly calls: readonly ComponentCall[]
  readonly problems: readonly ComponentProblem[]
}

type Range = { readonly from: number; readonly to: number }

interface Tag {
  readonly name: string
  readonly from: number
  readonly to: number
  readonly attributes: ComponentAttribute[]
  readonly selfClosing: boolean
}

const TAG_START = /<([A-Z][A-Za-z0-9_]*)(?=[\s/>])/g
const ATTRIBUTE_NAME = /[A-Za-z_:][\w:.-]*/y
const UNQUOTED_VALUE = /[^\s"'=<>`]+/y
const WHITESPACE = /\s*/y
const VERBATIM_NODES = new Set(['FencedCode', 'CodeBlock', 'InlineCode', 'CommentBlock', 'Comment'])

export class ComponentCallParser {
  /** Calls in Markdown text: code and comments are skipped. */
  findInMarkdown(text: string): CallScan {
    return this.find(text, verbatimRanges(text))
  }

  /** Calls in HTML text: nothing is skipped. */
  findInHtml(text: string): CallScan {
    return this.find(text, [])
  }

  private find(text: string, skip: readonly Range[]): CallScan {
    const calls: ComponentCall[] = []
    const problems: ComponentProblem[] = []
    let position = 0
    for (;;) {
      const tag = nextTag(text, position, skip)
      if (!tag) break
      if ('problem' in tag) {
        problems.push(tag.problem)
        position = tag.resume
        continue
      }
      if (tag.selfClosing) {
        calls.push(callOf(text, tag, tag.to))
        position = tag.to
        continue
      }
      const close = findClose(text, tag, skip)
      if (!close) {
        problems.push({
          message: `<${tag.name}> is never closed: end it with </${tag.name}> or write <${tag.name} />.`,
          severity: 'error',
          from: tag.from + 1,
          to: tag.from + 1 + tag.name.length,
          component: tag.name
        })
        position = tag.to
        continue
      }
      const children = { from: tag.to, to: close.from, text: text.slice(tag.to, close.from) }
      calls.push({ ...callOf(text, tag, close.to), children })
      position = close.to
    }
    return { calls, problems }
  }
}

function callOf(text: string, tag: Tag, to: number): ComponentCall {
  return {
    name: tag.name,
    from: tag.from,
    to,
    nameFrom: tag.from + 1,
    nameTo: tag.from + 1 + tag.name.length,
    attributes: tag.attributes,
    block: aloneOnLine(text, tag.from, to)
  }
}

function aloneOnLine(text: string, from: number, to: number): boolean {
  const lineStart = text.lastIndexOf('\n', from - 1) + 1
  const lineEnd = text.indexOf('\n', to)
  const before = text.slice(lineStart, from)
  const after = text.slice(to, lineEnd < 0 ? text.length : lineEnd)
  return before.trim() === '' && after.trim() === ''
}

type TagResult = Tag | { problem: ComponentProblem; resume: number }

/** The next opening tag at or after `from`, outside the skipped ranges. */
function nextTag(text: string, from: number, skip: readonly Range[]): TagResult | undefined {
  TAG_START.lastIndex = from
  for (let match = TAG_START.exec(text); match; match = TAG_START.exec(text)) {
    if (isSkipped(match.index, skip)) continue
    return readTag(text, match.index, match[1])
  }
  return undefined
}

/** Reads `<Name attr="v" ...>` or `.../>` starting at `from` (the "<"). */
function readTag(text: string, from: number, name: string): TagResult {
  const attributes: ComponentAttribute[] = []
  let position = from + 1 + name.length
  for (;;) {
    position = skipWhitespace(text, position)
    if (text.startsWith('/>', position)) {
      return { name, from, to: position + 2, attributes, selfClosing: true }
    }
    if (text[position] === '>')
      return { name, from, to: position + 1, attributes, selfClosing: false }

    const attribute = readAttribute(text, position)
    if (!attribute) {
      const problem: ComponentProblem = {
        message:
          position >= text.length
            ? `<${name}> is not finished: close it with > or />.`
            : `Unexpected text in <${name}>: write attributes as name="value".`,
        severity: 'error',
        from,
        to: Math.min(Math.max(position, from + 1 + name.length), text.length),
        component: name
      }
      return { problem, resume: from + 1 }
    }
    attributes.push(attribute)
    position = attribute.to
  }
}

function readAttribute(text: string, from: number): ComponentAttribute | undefined {
  ATTRIBUTE_NAME.lastIndex = from
  const nameMatch = ATTRIBUTE_NAME.exec(text)
  if (!nameMatch) return undefined
  const name = nameMatch[0]
  const afterName = from + name.length
  const equals = skipWhitespace(text, afterName)
  if (text[equals] !== '=') return { name, value: 'true', from, to: afterName }

  const valueStart = skipWhitespace(text, equals + 1)
  const quote = text[valueStart]
  if (quote === '"' || quote === "'") {
    const end = text.indexOf(quote, valueStart + 1)
    if (end < 0) return undefined
    return { name, value: decodeEntities(text.slice(valueStart + 1, end)), from, to: end + 1 }
  }
  UNQUOTED_VALUE.lastIndex = valueStart
  const unquoted = UNQUOTED_VALUE.exec(text)
  if (!unquoted) return undefined
  return { name, value: unquoted[0], from, to: valueStart + unquoted[0].length }
}

/** The matching `</Name>` after an opening tag, counting nested calls of the same name. */
function findClose(text: string, open: Tag, skip: readonly Range[]): Range | undefined {
  const pattern = new RegExp(`<(/?)${open.name}(?=[\\s/>])`, 'g')
  pattern.lastIndex = open.to
  let depth = 1
  for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
    if (isSkipped(match.index, skip)) continue
    if (match[1]) {
      const end = skipWhitespace(text, match.index + 2 + open.name.length)
      if (text[end] !== '>') continue
      if (--depth === 0) return { from: match.index, to: end + 1 }
      pattern.lastIndex = end + 1
      continue
    }
    const nested = readTag(text, match.index, open.name)
    if ('problem' in nested) continue
    if (!nested.selfClosing) depth++
    pattern.lastIndex = nested.to
  }
  return undefined
}

function skipWhitespace(text: string, from: number): number {
  WHITESPACE.lastIndex = from
  WHITESPACE.exec(text)
  return WHITESPACE.lastIndex
}

function isSkipped(position: number, skip: readonly Range[]): boolean {
  return skip.some((range) => position >= range.from && position < range.to)
}

/** Code and comments, where a tag is just text. */
function verbatimRanges(text: string): Range[] {
  const ranges: Range[] = []
  markdownParser.parse(text).iterate({
    enter(node) {
      if (!VERBATIM_NODES.has(node.name)) return undefined
      ranges.push({ from: node.from, to: node.to })
      return false
    }
  })
  return ranges
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

/** The few entities an attribute value needs to hold quotes and angle brackets. */
function decodeEntities(value: string): string {
  return value.replace(/&(amp|lt|gt|quot|apos);/g, (_, name: string) => ENTITIES[name])
}
