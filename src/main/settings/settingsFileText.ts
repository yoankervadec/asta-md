import { parseTree, type Node } from 'jsonc-parser'
import {
  SETTING_KEYS,
  sectionOf,
  sectionTitle,
  settingInfo,
  type SettingInfo
} from '@shared/settings/settingInfo'
import type { SettingKey } from '@shared/settings/schema'
import { parseSettingsText, setSettingsValue } from './parseSettingsText'

/*
 * settings.json lists every setting, commented out with its default and its
 * description above it: uncommenting a line (Cmd+/) and editing the value is how
 * one is changed. A value left commented keeps following the app's default, even
 * when a later version changes it. Settings the file does not mention yet (added
 * by a later version, or a file from before the list) are added at launch.
 */

const INDENT = '  '
const WIDTH = 88

const HEADER = `// Asta settings.
// Every setting is listed below with its default value, commented out. To change one,
// remove the // in front of it (Cmd+/) and edit the value; to go back to the default,
// comment it out again. Changes apply as soon as you save this file.
// Settings added by later versions of Asta appear here by themselves.
`

/** The text of a new settings.json: every setting, commented out. */
export function settingsTemplate(): string {
  const sections = new Map<string, SettingInfo[]>()
  for (const key of SETTING_KEYS) {
    const info = settingInfo(key)
    sections.set(info.section, [...(sections.get(info.section) ?? []), info])
  }
  const blocks = [...sections].map(
    ([section, infos]) =>
      sectionHeading(section) + '\n\n' + infos.map((info) => settingBlock(info)).join('\n\n')
  )
  return `${HEADER}{\n${blocks.join('\n\n')}\n}\n`
}

/**
 * The text with every setting it does not mention yet added, commented out, in its
 * section, after the settings before it in the list; and with a comma after the
 * last value, so that uncommenting a line after it keeps the file valid.
 * Undefined when nothing needs adding, or when the text is not a valid JSON object
 * (better to leave a broken file alone).
 *
 * A setting is mentioned when its key appears in quotes followed by a colon,
 * set or commented out. A file that sets nothing and holds only commented-out
 * settings (the short list of earlier versions) becomes the full list.
 */
export function addMissingSettings(text: string): string | undefined {
  const tree = validRoot(text)
  if (!tree) return undefined
  if (isUntouchedList(text, tree)) {
    const template = settingsTemplate()
    return text === template ? undefined : template
  }

  const comma = missingComma(text, tree)
  const lines = splitClosingBrace(
    (comma === undefined ? text : text.slice(0, comma) + ',' + text.slice(comma)).split('\n')
  )
  const closing = closingBraceLine(lines)
  const mentions = mentionLines(lines)

  // The blocks to insert before each line, in the list's order.
  const inserts = new Map<number, string[]>()
  const add = (line: number, block: string): void => {
    inserts.set(line, [...(inserts.get(line) ?? []), block])
  }
  const newSections = new Set<string>()
  for (const key of SETTING_KEYS.filter((k) => !mentions.has(k))) {
    const info = settingInfo(key)
    const before = previousMentioned(key, mentions)
    const after = nextMentioned(key, mentions)
    if (before !== undefined) {
      add(mentions.get(before)! + 1, settingBlock(info))
    } else if (after !== undefined) {
      add(blockStart(lines, mentions.get(after)!), settingBlock(info))
    } else if (newSections.has(info.section)) {
      add(closing, settingBlock(info))
    } else {
      // Nothing of its section yet: a new section before the closing brace.
      newSections.add(info.section)
      add(closing, sectionHeading(info.section) + '\n\n' + settingBlock(info))
    }
  }
  if (inserts.size === 0 && comma === undefined) return undefined

  // Bottom up, so the line numbers above stay right; a blank line around each group.
  for (const line of [...inserts.keys()].sort((a, b) => b - a)) {
    const previous = (lines[line - 1] ?? '').trim()
    const next = (lines[line] ?? '').trim()
    lines.splice(
      line,
      0,
      ...(previous === '' || previous.endsWith('{') ? [] : ['']),
      ...inserts.get(line)!.join('\n\n').split('\n'),
      ...(next === '' || next.startsWith('}') ? [] : [''])
    )
  }
  const result = lines.join('\n')
  return result === text ? undefined : result
}

/**
 * The text with one setting set (undefined: back to its default), keeping every
 * other line. A setting that is commented out is uncommented in place, and one
 * removed is commented out again, so it stays in its section with its description.
 * Otherwise as setSettingsValue: undefined when the file is broken.
 */
export function writeSetting(text: string, key: SettingKey, value: unknown): string | undefined {
  const { raw, problems } = parseSettingsText(text)
  if (problems.length > 0 || !isObject(raw)) return setSettingsValue(text, key, value)
  const isSet = Object.hasOwn(raw as object, key)
  const inPlace =
    value === undefined
      ? isSet
        ? commentOutSetting(text, key)
        : text
      : isSet
        ? undefined
        : uncommentSetting(text, key, value)
  return inPlace ?? setSettingsValue(text, key, value)
}

/** `// "key": default,` with the indentation of a setting in the file. */
export function commentedSetting(key: SettingKey): string {
  return `${INDENT}// ${settingLine(key, settingInfo(key).defaultValue)}`
}

/** `"key": value,` */
export function settingLine(key: string, value: unknown): string {
  return `${JSON.stringify(key)}: ${JSON.stringify(value)},`
}

/**
 * The text with `key` set to `value` on its commented-out line (`// "key": ...`),
 * which is uncommented. Undefined when there is no such line, or when the result
 * would not be a valid JSON object setting `key` to `value`.
 */
export function uncommentSetting(text: string, key: string, value: unknown): string | undefined {
  const lines = text.split('\n')
  const index = lines.findIndex((line) => commentedKeyOf(line) === key)
  if (index === -1) return undefined
  const indent = /^\s*/.exec(lines[index])![0]
  lines[index] = indent + settingLine(key, value)
  return checked(lines.join('\n'), key, value)
}

/**
 * The text with `key`'s line (`"key": value,` alone on its line) commented out,
 * showing its default. Undefined when the line is not found alone, or when the
 * result would not be valid.
 */
export function commentOutSetting(text: string, key: SettingKey): string | undefined {
  const lines = text.split('\n')
  const pattern = new RegExp(`^\\s*${escapeRegExp(JSON.stringify(key))}\\s*:[^,]*,?\\s*$`)
  const index = lines.findIndex((line) => pattern.test(line))
  if (index === -1) return undefined
  const indent = /^\s*/.exec(lines[index])![0]
  lines[index] = `${indent}// ${settingLine(key, settingInfo(key).defaultValue)}`
  return checked(lines.join('\n'), key, undefined)
}

function checked(text: string, key: string, value: unknown): string | undefined {
  const { raw, problems } = parseSettingsText(text)
  if (problems.length > 0 || !isObject(raw)) return undefined
  return (raw as Record<string, unknown>)[key] === value ? text : undefined
}

function sectionHeading(section: string): string {
  return `${INDENT}// ---- ${sectionTitle(section)} ----`
}

/** The description, wrapped, then the commented-out setting. */
function settingBlock(info: SettingInfo): string {
  return [...wrapComment(info.description), commentedSetting(info.key)].join('\n')
}

function wrapComment(text: string): string[] {
  const prefix = `${INDENT}// `
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (line && prefix.length + line.length + 1 + word.length > WIDTH) {
      lines.push(prefix + line)
      line = word
    } else {
      line = line ? `${line} ${word}` : word
    }
  }
  if (line) lines.push(prefix + line)
  return lines
}

/** The line of each setting the text mentions, set or commented out (its last mention). */
function mentionLines(lines: readonly string[]): Map<SettingKey, number> {
  const mentions = new Map<SettingKey, number>()
  lines.forEach((line, index) => {
    for (const match of line.matchAll(/"([^"\\]+)"\s*:/g)) {
      const key = match[1] as SettingKey
      if (SETTING_KEYS.includes(key)) mentions.set(key, index)
    }
  })
  return mentions
}

/** The nearest setting before `key` in the list, of its section, that the file mentions. */
function previousMentioned(
  key: SettingKey,
  mentions: Map<SettingKey, number>
): SettingKey | undefined {
  const index = SETTING_KEYS.indexOf(key)
  for (let i = index - 1; i >= 0; i--) {
    const other = SETTING_KEYS[i]
    if (sectionOf(other) !== sectionOf(key)) return undefined
    if (mentions.has(other)) return other
  }
  return undefined
}

function nextMentioned(key: SettingKey, mentions: Map<SettingKey, number>): SettingKey | undefined {
  const index = SETTING_KEYS.indexOf(key)
  for (let i = index + 1; i < SETTING_KEYS.length; i++) {
    const other = SETTING_KEYS[i]
    if (sectionOf(other) !== sectionOf(key)) return undefined
    if (mentions.has(other)) return other
  }
  return undefined
}

/** The first line of the comment block right above `line` (its description), or `line`. */
function blockStart(lines: readonly string[], line: number): number {
  let start = line
  while (start > 0 && /^\s*\/\/(?!\s*"[^"]+"\s*:)/.test(lines[start - 1])) start--
  return start
}

function closingBraceLine(lines: readonly string[]): number {
  for (let i = lines.length - 1; i >= 0; i--) {
    if (lines[i].replace(/\/\/.*$/, '').includes('}')) return i
  }
  return lines.length - 1
}

/** Where a comma is missing after the last value, or undefined. */
function missingComma(text: string, root: Node): number | undefined {
  const last = root.children?.at(-1)
  if (!last) return undefined
  const end = last.offset + last.length
  const rest = text.slice(end).replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, '')
  return rest.trimStart().startsWith(',') ? undefined : end
}

/** Nothing set, and nothing but commented-out settings inside the braces. */
function isUntouchedList(text: string, root: Node): boolean {
  if ((root.children?.length ?? 0) > 0) return false
  const inside = text.slice(root.offset + 1, root.offset + root.length - 1)
  return inside
    .split('\n')
    .every((line) => line.trim() === '' || commentedKeyOf(line) !== undefined)
}

/** The closing brace on a line of its own, when it shares one with other text. */
function splitClosingBrace(lines: string[]): string[] {
  const index = closingBraceLine(lines)
  const line = lines[index]
  const brace = line.lastIndexOf('}')
  if (line.slice(0, brace).trim() === '') return lines
  return [
    ...lines.slice(0, index),
    line.slice(0, brace).trimEnd(),
    line.slice(brace),
    ...lines.slice(index + 1)
  ]
}

function validRoot(text: string): Node | undefined {
  const { raw, problems } = parseSettingsText(text)
  if (problems.length > 0 || !isObject(raw)) return undefined
  return parseTree(text, [], { allowTrailingComma: true })
}

/** The key of a commented-out setting line (`// "key": value`), or undefined. */
function commentedKeyOf(line: string): string | undefined {
  const quoted = /^\s*\/\/\s*("(?:[^"\\]|\\.)*")\s*:/.exec(line)?.[1]
  return quoted === undefined ? undefined : (JSON.parse(quoted) as string)
}

function isObject(value: unknown): boolean {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
