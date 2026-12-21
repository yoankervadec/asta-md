import {
  createScanner,
  findNodeAtOffset,
  getLocation,
  parseTree,
  printParseErrorCode,
  type Node,
  type ParseError
} from 'jsonc-parser'
import {
  isSettingKey,
  SETTING_KEYS,
  settingInfo,
  settingValueProblem,
  type SettingInfo
} from './settingInfo'

/*
 * settings.json in the editor: what completion offers, what a hover shows and
 * what is wrong, found in the text alone. The editor (SettingsAssist) shows them.
 */

/**
 * Whether a file is one of the user's settings files: the global settings.json in
 * the app's data folder, or an environment's (environments/<name>/settings.json).
 */
export function isSettingsFilePath(filePath: string | null, dataFolder: string): boolean {
  if (!filePath) return false
  const normalize = (path: string): string => path.replace(/\\/g, '/').replace(/\/+$/, '')
  const folder = normalize(dataFolder) + '/'
  const path = normalize(filePath)
  if (!path.startsWith(folder)) return false
  const relative = path.slice(folder.length)
  return relative === 'settings.json' || /^environments\/[^/]+\/settings\.json$/.test(relative)
}

export interface SettingsCompletionOption {
  /** What the typed text is matched against: quoted when the text starts with a quote. */
  readonly label: string
  readonly info: SettingInfo
  /** The text replacing from..to. */
  readonly insert: string
  /** What to select afterwards, as offsets into `insert` (the value of a new setting). */
  readonly select: readonly [number, number]
  readonly kind: 'key' | 'value'
}

export interface SettingsCompletion {
  readonly from: number
  readonly to: number
  readonly options: readonly SettingsCompletionOption[]
}

/**
 * What to offer at `pos`: setting names where a key goes (except those already
 * set), the values a setting accepts after its colon. Nothing in comments.
 */
export function settingsCompletion(text: string, pos: number): SettingsCompletion | null {
  if (isInComment(text, pos)) return null
  const location = getLocation(text, pos)
  if (location.path.length !== 1) return null
  const node = location.previousNode
  const atNode = node && pos >= node.offset && pos <= node.offset + node.length ? node : undefined

  if (location.isAtPropertyKey) {
    const from = atNode ? atNode.offset : pos - /[\w.]*$/.exec(text.slice(0, pos))![0].length
    const to = atNode ? atNode.offset + atNode.length : pos
    const set = setKeys(text)
    const current = atNode ? text.slice(atNode.offset + 1, pos) : text.slice(from, pos)
    const rest = text.slice(to)
    // Renaming the key of a written setting: the name alone.
    const nameOnly = /^\s*:/.test(rest)
    const comma = /^\s*,/.test(rest) ? '' : ','
    const options = SETTING_KEYS.filter((key) => !set.has(key) || key === current).map((key) => {
      const info = settingInfo(key)
      const name = JSON.stringify(key)
      if (nameOnly)
        return {
          label: atNode ? JSON.stringify(key) : key,
          info,
          insert: name,
          select: [name.length, name.length] as const,
          kind: 'key' as const
        }
      const value = JSON.stringify(info.defaultValue)
      const insert = `${name}: ${value}${comma}`
      const start = name.length + 2
      return {
        label: atNode ? JSON.stringify(key) : key,
        info,
        insert,
        select: [start, start + value.length] as const,
        kind: 'key' as const
      }
    })
    return { from, to, options }
  }

  const key = String(location.path[0])
  if (!isSettingKey(key)) return null
  const info = settingInfo(key)
  const valueNode = atNode && atNode.type !== 'property' ? atNode : undefined
  const from = valueNode ? valueNode.offset : pos - /[\w.-]*$/.exec(text.slice(0, pos))![0].length
  const to = valueNode ? valueNode.offset + valueNode.length : pos
  const options = valuesOf(info).map((value) => {
    const insert = JSON.stringify(value)
    return {
      label: insert,
      info,
      insert,
      select: [insert.length, insert.length] as const,
      kind: 'value' as const
    }
  })
  return { from, to, options }
}

export interface SettingsHover {
  readonly from: number
  readonly to: number
  readonly info: SettingInfo
}

/** The setting whose key or value is at `pos`. */
export function settingsHover(text: string, pos: number): SettingsHover | null {
  const tree = parseTree(text, [], { allowTrailingComma: true })
  if (!tree || tree.type !== 'object') return null
  const node = findNodeAtOffset(tree, pos, true)
  const property = node?.parent
  if (!node || property?.type !== 'property' || property.parent !== tree) return null
  const key = property.children?.[0]?.value
  if (typeof key !== 'string' || !isSettingKey(key)) return null
  return { from: node.offset, to: node.offset + node.length, info: settingInfo(key) }
}

export interface SettingsProblemAt {
  readonly from: number
  readonly to: number
  readonly severity: 'error' | 'warning'
  readonly message: string
}

/** Syntax errors, unknown settings, invalid values and settings set twice. */
export function checkSettingsText(text: string): SettingsProblemAt[] {
  const problems: SettingsProblemAt[] = []
  const errors: ParseError[] = []
  const tree = parseTree(text, errors, { allowTrailingComma: true })
  for (const error of errors) {
    problems.push({
      from: error.offset,
      to: error.offset + Math.max(error.length, 1),
      severity: 'error',
      message: sentence(printParseErrorCode(error.error))
    })
  }
  if (!tree) return problems
  if (tree.type !== 'object') {
    problems.push({
      from: tree.offset,
      to: tree.offset + tree.length,
      severity: 'error',
      message: 'Settings must be an object: { "editor.fontSize": 16 }.'
    })
    return problems
  }

  const seen = new Map<string, Node>()
  for (const property of tree.children ?? []) {
    const [keyNode, valueNode] = property.children ?? []
    if (!keyNode || typeof keyNode.value !== 'string') continue
    const key = keyNode.value
    const keyRange = { from: keyNode.offset, to: keyNode.offset + keyNode.length }
    const earlier = seen.get(key)
    if (earlier) {
      problems.push({
        from: earlier.offset,
        to: earlier.offset + earlier.length,
        severity: 'warning',
        message: 'Set again below, which wins.'
      })
    }
    seen.set(key, keyNode)
    if (!isSettingKey(key)) {
      problems.push({ ...keyRange, severity: 'warning', message: unknownMessage(key) })
      continue
    }
    if (!valueNode) continue
    const problem = settingValueProblem(key, nodeValue(valueNode))
    if (problem) {
      const fallback = JSON.stringify(settingInfo(key).defaultValue)
      problems.push({
        from: valueNode.offset,
        to: valueNode.offset + valueNode.length,
        severity: 'error',
        message: `${problem}. The default (${fallback}) applies.`
      })
    }
  }
  return problems
}

// jsonc-parser's SyntaxKind is a const enum, which isolatedModules cannot read.
const LINE_COMMENT = 12
const BLOCK_COMMENT = 13
const EOF = 17

/** Whether `pos` is inside a comment (a line comment up to its line's end). */
export function isInComment(text: string, pos: number): boolean {
  const scanner = createScanner(text, false)
  for (let kind = scanner.scan(); kind !== EOF; kind = scanner.scan()) {
    const start = scanner.getTokenOffset()
    if (start >= pos) return false
    const end = start + scanner.getTokenLength()
    if (kind === LINE_COMMENT && pos <= end) return true
    if (kind === BLOCK_COMMENT && pos < end) return true
  }
  return false
}

/** The keys set (not commented out) at the top level. */
function setKeys(text: string): Set<string> {
  const tree = parseTree(text, [], { allowTrailingComma: true })
  const keys = new Set<string>()
  for (const property of tree?.type === 'object' ? (tree.children ?? []) : []) {
    const key = property.children?.[0]?.value
    if (typeof key === 'string') keys.add(key)
  }
  return keys
}

function valuesOf(info: SettingInfo): unknown[] {
  switch (info.type.kind) {
    case 'boolean':
      return [true, false]
    case 'enum':
      return [...info.type.values]
    default:
      return [info.defaultValue]
  }
}

function nodeValue(node: Node): unknown {
  switch (node.type) {
    case 'object':
      return Object.fromEntries(
        (node.children ?? []).map((p) => [
          p.children?.[0]?.value,
          p.children?.[1] && nodeValue(p.children[1])
        ])
      )
    case 'array':
      return (node.children ?? []).map(nodeValue)
    default:
      return node.value
  }
}

/** A close setting name, for a typo. */
function unknownMessage(key: string): string {
  const lower = key.toLowerCase()
  const near = SETTING_KEYS.find(
    (k) => k.toLowerCase() === lower || k.toLowerCase().endsWith('.' + lower)
  )
  return near ? `Unknown setting. Did you mean "${near}"?` : 'Unknown setting.'
}

/** "CommaExpected" -> "Comma expected." */
function sentence(code: string): string {
  const words = code.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()
  return words.charAt(0).toUpperCase() + words.slice(1) + '.'
}
