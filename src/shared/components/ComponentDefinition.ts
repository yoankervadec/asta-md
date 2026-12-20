import { parse as parseYaml } from 'yaml'
import { splitFrontMatter } from '../markdown/frontMatter'
import { Template } from './Template'

/*
 * One component, read from its file (`Header.md`, `Callout.html`...):
 *
 *   ---
 *   description: Course header
 *   params:
 *     title: { required: true, description: Lecture title }
 *     date: ""                      # shorthand: a default value
 *     teacher: "{{ doc.author }}"   # defaults may read the document's front matter
 *   ---
 *   <style>
 *     .course { border-bottom: 1px solid; }
 *   </style>
 *   <header class="course"><h1>{{ title }}</h1></header>
 *
 * The file name is the component's name and its extension the body's language.
 * `<style>` blocks are taken out of the body: they are the same for every use, so
 * the page adds them once. Per-use styling goes in `style="..."` attributes, which
 * may use slots like any other text.
 */

export type ComponentLanguage = 'markdown' | 'html'

export interface ComponentParam {
  readonly name: string
  readonly required: boolean
  /** Used when the call leaves the parameter out; may contain `{{ doc.* }}`. */
  readonly defaultValue: string
  readonly description?: string
}

/** Slot names with a fixed meaning, never parameters. */
export const RESERVED_SLOTS = ['children', 'doc'] as const

/** PascalCase, as in JSX: the capital is what tells a component from an HTML tag. */
const COMPONENT_NAME = /^[A-Z][A-Za-z0-9_]{0,63}$/
const PARAM_NAME = /^[A-Za-z_][\w-]*$/
const EXTENSIONS: Record<string, ComponentLanguage> = { md: 'markdown', html: 'html' }
const STYLE_BLOCK = /<style\b[^>]*>([\s\S]*?)<\/style\s*>[ \t]*\r?\n?/gi

export function isValidComponentName(name: string): boolean {
  return COMPONENT_NAME.test(name)
}

/** Name and language of a component file, or undefined if the file is not one. */
export function componentFileInfo(
  fileName: string
): { name: string; language: ComponentLanguage } | undefined {
  const dot = fileName.lastIndexOf('.')
  if (dot <= 0) return undefined
  const language = EXTENSIONS[fileName.slice(dot + 1).toLowerCase()]
  const name = fileName.slice(0, dot)
  return language && isValidComponentName(name) ? { name, language } : undefined
}

/** A component file as read from disk: what the main process sends to windows. */
export interface ComponentSource {
  readonly name: string
  readonly language: ComponentLanguage
  readonly text: string
}

export interface ParsedComponent {
  readonly definition: ComponentDefinition
  /** Problems in the file; the component still works, without what was wrong. */
  readonly problems: readonly string[]
}

export class ComponentDefinition {
  constructor(
    readonly name: string,
    readonly language: ComponentLanguage,
    readonly template: Template,
    readonly params: ReadonlyMap<string, ComponentParam> = new Map(),
    readonly styles: readonly string[] = [],
    readonly description?: string
  ) {}

  /** Reads a component file. Never throws: what cannot be read is reported and skipped. */
  static parse(name: string, language: ComponentLanguage, text: string): ParsedComponent {
    const problems: string[] = []
    const { yaml, body } = splitFrontMatter(text)
    const meta = readMeta(yaml, problems)

    const styles: string[] = []
    const template = body.replace(STYLE_BLOCK, (_, css: string) => {
      if (css.trim()) styles.push(css.trim())
      return ''
    })

    const params = readParams(meta.params, problems)
    const description = typeof meta.description === 'string' ? meta.description : undefined
    const definition = new ComponentDefinition(
      name,
      language,
      new Template(template.replace(/^\s*\n/, '').trimEnd()),
      params,
      styles,
      description
    )
    return { definition, problems }
  }
}

function readMeta(yaml: string, problems: string[]): Record<string, unknown> {
  if (!yaml.trim()) return {}
  try {
    const value: unknown = parseYaml(yaml)
    if (isRecord(value)) return value
    problems.push('The front matter must be a list of keys.')
  } catch (error) {
    problems.push(`The front matter is not valid YAML: ${(error as Error).message}`)
  }
  return {}
}

function readParams(raw: unknown, problems: string[]): Map<string, ComponentParam> {
  const params = new Map<string, ComponentParam>()
  if (raw === undefined || raw === null) return params
  if (!isRecord(raw)) {
    problems.push('"params" must list parameters by name.')
    return params
  }
  for (const [name, spec] of Object.entries(raw)) {
    if (!PARAM_NAME.test(name) || (RESERVED_SLOTS as readonly string[]).includes(name)) {
      problems.push(`"${name}" cannot be a parameter name.`)
      continue
    }
    const param = readParam(name, spec)
    if (param) params.set(name, param)
    else
      problems.push(
        `Parameter "${name}": expected a default value or { required, default, description }.`
      )
  }
  return params
}

/** `title:` (required), `title: "x"` (default), or `title: { required, default, description }`. */
function readParam(name: string, spec: unknown): ComponentParam | undefined {
  if (spec === null) return { name, required: true, defaultValue: '' }
  if (isScalar(spec)) return { name, required: false, defaultValue: String(spec) }
  if (!isRecord(spec)) return undefined
  const { required, description } = spec
  const fallback = spec.default
  if (fallback !== undefined && fallback !== null && !isScalar(fallback)) return undefined
  return {
    name,
    required: required === true,
    defaultValue: fallback === undefined || fallback === null ? '' : String(fallback),
    description: typeof description === 'string' ? description : undefined
  }
}

function isScalar(value: unknown): value is string | number | boolean {
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
