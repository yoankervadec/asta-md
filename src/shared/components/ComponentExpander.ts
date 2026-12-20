import { parse as parseYaml } from 'yaml'
import { splitFrontMatter } from '../markdown/frontMatter'
import { LineIndex } from '../text/LineIndex'
import type { ComponentCall } from './ComponentCall'
import { ComponentCallParser } from './ComponentCallParser'
import type { ComponentDefinition } from './ComponentDefinition'
import type { ComponentProblem } from './ComponentProblem'
import { MappedText, type SourceLines, type TextOrigin } from './MappedText'
import type { ComponentSet } from './ComponentSet'
import { Template, type SlotResolver } from './Template'

/*
 * Turns a document using components into HTML, for the preview and exports.
 *
 * A Markdown component's output is Markdown: it is spliced into the document text
 * before rendering, and read again (it may call other components). An HTML
 * component's output is HTML: it must not go through the Markdown renderer, which
 * would treat its indentation as code or stop at its blank lines, so it is left as
 * a placeholder word and put back once the Markdown is rendered.
 *
 * Inside a template:
 *   {{ name }}      a parameter: the call's attribute, or the parameter's default
 *   {{ doc.key }}   the document's front matter (empty when absent)
 *   {{ children }}  what is between the tags. For an HTML component it arrives
 *                   already rendered to HTML; for a Markdown one, as Markdown.
 * Values are HTML-escaped in HTML components and inserted as typed in Markdown ones.
 *
 * Problems never stop the expansion: the faulty part renders empty and is reported.
 * A tag naming no component is shown as typed (`List<String>` in prose).
 */

/** Renders Markdown (without components) to HTML: the preview's renderer. */
export interface MarkdownRenderer {
  /**
   * `lines` tells which document lines each line of `markdown` comes from, for a
   * renderer that marks its output with them (the preview, for scroll sync).
   */
  render(markdown: string, lines?: SourceLines): string
}

export interface ExpandedDocument {
  readonly html: string
  /** The `<style>` blocks of the components used, each component's once, in order of use. */
  readonly styles: readonly string[]
  readonly problems: readonly ComponentProblem[]
}

/** Deeper than this, a component calling components is assumed to loop. */
export const MAX_COMPONENT_DEPTH = 16

export class ComponentExpander {
  constructor(
    private readonly components: ComponentSet,
    private readonly renderer: MarkdownRenderer,
    private readonly parser = new ComponentCallParser()
  ) {}

  /** The whole document, front matter included (it feeds `{{ doc.* }}`). */
  expand(document: string): ExpandedDocument {
    return new Expansion(this.components, this.renderer, this.parser).run(document)
  }
}

type Range = { readonly from: number; readonly to: number }

/**
 * Where a piece of text being expanded comes from, so problems point at the
 * right place: document text has an offset; text produced by a component is
 * pinned to the document call that produced it (the site).
 */
interface Context {
  /** Components being expanded around this text, outermost first. */
  readonly stack: readonly string[]
  readonly offset: number
  readonly site?: Range
}

type Origin = 'markdown' | 'html'

/** One run of the expander: the state that lives as long as one document's expansion. */
class Expansion {
  private readonly problems: ComponentProblem[] = []
  private readonly styles = new Map<string, readonly string[]>()
  private readonly fragments = new Map<string, string>()
  private readonly token = `asta${Math.random().toString(36).slice(2, 10)}x`
  private readonly tokenPattern = new RegExp(`(<p>\\s*)?${this.token}(\\d+)x(\\s*</p>)?`, 'g')
  private doc: unknown = {}
  /** The document's lines, to tell which of them each rendered block comes from. */
  private lines = new LineIndex('')

  constructor(
    private readonly components: ComponentSet,
    private readonly renderer: MarkdownRenderer,
    private readonly parser: ComponentCallParser
  ) {}

  run(document: string): ExpandedDocument {
    const { yaml, body, bodyFrom } = splitFrontMatter(document)
    this.doc = readDocumentData(yaml)
    this.lines = new LineIndex(document)
    const html = this.markdownToHtml(body, { stack: [], offset: bodyFrom })
    return { html, styles: [...this.styles.values()].flat(), problems: this.problems }
  }

  // Text of each kind, with its calls expanded

  private markdownToHtml(markdown: string, context: Context): string {
    const expanded = this.expandMarkdown(markdown, context)
    const html = this.renderer.render(expanded.text, expanded.sourceLines(this.lines))
    return this.fillFragments(html)
  }

  /**
   * Markdown components inlined, HTML ones replaced by placeholders. The result
   * remembers where its pieces come from: the text between calls from the
   * document (or from the call this text was produced by), each call's output
   * from the call.
   */
  private expandMarkdown(markdown: string, context: Context): MappedText {
    const scan = this.parser.findInMarkdown(markdown)
    this.report(scan.problems, context)
    const result = new MappedText()
    let last = 0
    for (const call of scan.calls) {
      result.append(markdown.slice(last, call.from), originOf(context, last))
      const output = this.expandCall(call, 'markdown', context, markdown)
      const text =
        output.language === 'html'
          ? this.fragment(output.text)
          : call.block
            ? indentContinuation(output.text, lineIndent(markdown, call.from))
            : output.text
      result.append(text, originOf(context, call.from, call.to))
      last = call.to
    }
    result.append(markdown.slice(last), originOf(context, last))
    return result
  }

  private expandHtml(html: string, context: Context): string {
    const scan = this.parser.findInHtml(html)
    this.report(scan.problems, context)
    return replaceCalls(html, scan.calls, (call) => {
      const output = this.expandCall(call, 'html', context, html)
      return output.language === 'html' ? output.text : this.markdownToHtml(output.text, context)
    })
  }

  // One call

  /** The call's output, fully expanded, in the component's language. */
  private expandCall(
    call: ComponentCall,
    origin: Origin,
    context: Context,
    source: string
  ): { text: string; language: Origin } {
    const empty = { text: '', language: 'markdown' as const }
    this.report(this.components.check(call), context)
    const definition = this.components.get(call.name)
    if (!definition) {
      const typed = source.slice(call.from, call.to)
      return origin === 'markdown'
        ? { text: typed.replace(/</g, '&lt;'), language: 'markdown' }
        : { text: escapeHtml(typed), language: 'html' }
    }
    if (context.stack.includes(call.name) || context.stack.length >= MAX_COMPONENT_DEPTH) {
      const chain = [...context.stack, call.name].join(' > ')
      this.report([callError(call, `<${call.name}> calls itself (${chain}).`)], context)
      return empty
    }
    if (!this.styles.has(definition.name)) this.styles.set(definition.name, definition.styles)

    const inside: Context = {
      stack: [...context.stack, call.name],
      offset: 0,
      site: context.site ?? { from: context.offset + call.from, to: context.offset + call.to }
    }
    const rendered = definition.template.render(this.slots(definition, call, origin, context))
    if (rendered.unknown.length > 0) {
      const names = rendered.unknown.map((path) => `{{ ${path} }}`).join(', ')
      this.report(
        [callError(call, `<${call.name}> uses ${names}, which it does not define.`)],
        context
      )
    }
    if (definition.language === 'markdown') {
      return { text: this.expandMarkdown(rendered.text, inside).text, language: 'markdown' }
    }
    return { text: this.expandHtml(rendered.text, inside), language: 'html' }
  }

  private slots(
    definition: ComponentDefinition,
    call: ComponentCall,
    origin: Origin,
    context: Context
  ): SlotResolver {
    const html = definition.language === 'html'
    const escape = html ? escapeHtml : (value: string): string => value
    const given = new Map(call.attributes.map((a) => [a.name, a.value]))
    const fromDocument: SlotResolver = (path) =>
      path[0] === 'doc' ? lookup(this.doc, path.slice(1)) : undefined

    return (path) => {
      if (path[0] === 'doc') return escape(fromDocument(path) ?? '')
      if (path.length !== 1) return undefined
      const [name] = path
      if (name === 'children')
        return html ? this.childrenAsHtml(call, origin, context) : (call.children?.text ?? '')
      const param = definition.params.get(name)
      if (!param) return undefined
      const value = given.get(name) ?? new Template(param.defaultValue).render(fromDocument).text
      return escape(value)
    }
  }

  /**
   * Children are the caller's text, so they are read in the caller's language and
   * their problems point into the caller (the document, when called from it).
   * Returned as a placeholder, so the component's own output can be scanned for
   * calls without reading the children a second time.
   */
  private childrenAsHtml(call: ComponentCall, origin: Origin, context: Context): string {
    if (!call.children) return ''
    const at: Context = { ...context, offset: context.offset + call.children.from }
    const text = call.children.text
    const html = origin === 'markdown' ? this.markdownToHtml(text, at) : this.expandHtml(text, at)
    return this.fragment(html)
  }

  // Placeholders

  private fragment(html: string): string {
    const id = this.fragments.size
    this.fragments.set(String(id), html)
    return `${this.token}${id}x`
  }

  /** Puts the HTML back, unwrapping a placeholder the renderer made a paragraph of. */
  private fillFragments(html: string): string {
    return html.replace(this.tokenPattern, (match, open?: string, id?: string, close?: string) => {
      const fragment = this.fragments.get(id!)
      if (fragment === undefined) return match
      const filled = this.fillFragments(fragment)
      if (open && close) return filled
      return (open ?? '') + filled + (close ?? '')
    })
  }

  // Problems

  private report(problems: readonly ComponentProblem[], context: Context): void {
    for (const problem of problems) {
      const where = context.site ?? {
        from: context.offset + problem.from,
        to: context.offset + problem.to
      }
      const located = { ...problem, from: where.from, to: where.to }
      const message = context.site
        ? `In <${context.stack.at(-1)}>: ${problem.message}`
        : problem.message
      const duplicate = this.problems.some(
        (p) => p.from === located.from && p.to === located.to && p.message === message
      )
      if (!duplicate) this.problems.push({ ...located, message })
    }
  }
}

/**
 * Where text at `from` (to `to`, for a call's output) in a text being expanded
 * comes from: copied from the document, or produced by the document call the
 * text itself comes from.
 */
function originOf(context: Context, from: number, to?: number): TextOrigin {
  if (context.site) return { producedFrom: context.site.from, to: context.site.to }
  if (to === undefined) return { copiedFrom: context.offset + from }
  return { producedFrom: context.offset + from, to: context.offset + to }
}

function callError(call: ComponentCall, message: string): ComponentProblem {
  return { message, severity: 'error', from: call.nameFrom, to: call.nameTo }
}

/** `text` with each call replaced by `replacement(call)`. Calls are in order and do not overlap. */
function replaceCalls(
  text: string,
  calls: readonly ComponentCall[],
  replacement: (call: ComponentCall) => string
): string {
  let result = ''
  let last = 0
  for (const call of calls) {
    result += text.slice(last, call.from) + replacement(call)
    last = call.to
  }
  return result + text.slice(last)
}

function lineIndent(text: string, position: number): string {
  const lineStart = text.lastIndexOf('\n', position - 1) + 1
  return text.slice(lineStart, position)
}

/** A block output keeps the call's indentation (inside a list item, for example). */
function indentContinuation(text: string, indent: string): string {
  const trimmed = text.replace(/\n+$/, '')
  return indent ? trimmed.replace(/\n(?=.)/g, `\n${indent}`) : trimmed
}

function readDocumentData(yaml: string): unknown {
  if (!yaml.trim()) return {}
  try {
    return parseYaml(yaml) ?? {}
  } catch {
    return {} // The editor already shows broken front matter; components just see none.
  }
}

/** A front matter value as text: scalars as written, anything else empty. */
function lookup(data: unknown, path: readonly string[]): string {
  let value = data
  for (const key of path) {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return ''
    value = (value as Record<string, unknown>)[key]
  }
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  return ''
}

const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => HTML_ESCAPES[c])
}
