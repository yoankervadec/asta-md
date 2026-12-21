import type { z } from 'zod'
import { settingsSchema, type SettingKey } from './schema'

/** What a setting accepts, read from its schema. */
export type SettingType =
  | { readonly kind: 'boolean' }
  | { readonly kind: 'enum'; readonly values: readonly string[] }
  | {
      readonly kind: 'number'
      readonly integer: boolean
      readonly min: number | undefined
      readonly max: number | undefined
    }
  | { readonly kind: 'string' }

/** A setting as settings.json shows it: completion, hovers and the full list. */
export interface SettingInfo {
  readonly key: SettingKey
  readonly description: string
  readonly defaultValue: unknown
  readonly type: SettingType
  /** The first part of the key: "editor" for "editor.fontSize". */
  readonly section: string
}

/** Every setting, in the schema's order. */
export const SETTING_KEYS = Object.keys(settingsSchema.shape) as SettingKey[]

/** The heading of each section in settings.json. */
const SECTION_TITLES: Readonly<Record<string, string>> = {
  window: 'The window',
  editor: 'The editor',
  markdown: 'Markdown and the preview',
  workbench: 'The workbench'
}

export function isSettingKey(key: string): key is SettingKey {
  return Object.hasOwn(settingsSchema.shape, key)
}

export function sectionOf(key: string): string {
  return key.split('.')[0]
}

export function sectionTitle(section: string): string {
  return SECTION_TITLES[section] ?? section.charAt(0).toUpperCase() + section.slice(1)
}

export function settingInfo(key: SettingKey): SettingInfo {
  const schema = settingsSchema.shape[key]
  return {
    key,
    description: schema.description ?? '',
    defaultValue: schema.def.defaultValue,
    type: typeOf(schema.unwrap()),
    section: sectionOf(key)
  }
}

/**
 * Why `value` is not valid for `key`, or undefined when it is. The message is
 * zod's ("Too big: expected number to be <=1").
 */
export function settingValueProblem(key: SettingKey, value: unknown): string | undefined {
  const result = settingsSchema.shape[key].safeParse(value)
  return result.success ? undefined : result.error.issues.map((i) => i.message).join('; ')
}

/** "true | false", "\"on\" | \"off\"", "integer from 1 to 8", "text". */
export function describeType(type: SettingType): string {
  switch (type.kind) {
    case 'boolean':
      return 'true | false'
    case 'enum':
      return type.values.map((v) => JSON.stringify(v)).join(' | ')
    case 'string':
      return 'text'
    case 'number': {
      const noun = type.integer ? 'whole number' : 'number'
      if (type.min !== undefined && type.max !== undefined) {
        return `${noun} from ${type.min} to ${type.max}`
      }
      if (type.min !== undefined) return `${noun}, at least ${type.min}`
      if (type.max !== undefined) return `${noun}, at most ${type.max}`
      return noun
    }
  }
}

function typeOf(schema: z.ZodType): SettingType {
  const def = schema.def as { type: string }
  switch (def.type) {
    case 'boolean':
      return { kind: 'boolean' }
    case 'enum':
      return { kind: 'enum', values: (schema as z.ZodEnum).options as string[] }
    case 'number': {
      const number = schema as z.ZodNumber
      const finite = (n: number | null): number | undefined =>
        n === null || !Number.isFinite(n) ? undefined : n
      return {
        kind: 'number',
        integer: number.isInt ?? false,
        min: finite(number.minValue),
        max: finite(number.maxValue)
      }
    }
    default:
      return { kind: 'string' }
  }
}
