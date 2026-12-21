import {
  applyEdits,
  modify,
  parse as parseJsonc,
  printParseErrorCode,
  type ParseError
} from 'jsonc-parser'
import type { SettingsProblem } from '@shared/settings/SettingsResolver'

export interface ParsedSettingsText {
  /** The parsed JSON value: an object for a valid file, anything otherwise. */
  readonly raw: unknown
  readonly problems: readonly SettingsProblem[]
}

/**
 * Parses a settings file as VS Code does: comments and trailing commas allowed.
 * Syntax errors are reported, and whatever could be parsed is still returned.
 */
export function parseSettingsText(text: string): ParsedSettingsText {
  const errors: ParseError[] = []
  const raw: unknown = parseJsonc(text, errors, { allowTrailingComma: true })
  const problems = errors.map((e) => ({
    key: '',
    message: `${printParseErrorCode(e.error)} at offset ${e.offset}`
  }))
  return { raw, problems }
}

/** Problems go to the terminal; the editor underlines them in the file (settingsDocument). */
export function reportSettingsProblems(source: string, problems: readonly SettingsProblem[]): void {
  for (const p of problems) {
    console.warn(`[settings] ${source}: ${p.key ? `"${p.key}": ` : ''}${p.message}`)
  }
}

/**
 * The settings file's text with one key set (undefined removes it), keeping every
 * other line, comments included. Undefined when the text has a syntax error or is
 * not a JSON object: better to leave a broken file alone than to guess.
 */
export function setSettingsValue(text: string, key: string, value: unknown): string | undefined {
  const source = text.trim() === '' ? '{}\n' : text
  const { raw, problems } = parseSettingsText(source)
  if (problems.length > 0 || typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return undefined
  }
  const edits = modify(source, [key], value, {
    formattingOptions: { insertSpaces: true, tabSize: 2, eol: '\n' }
  })
  return applyEdits(source, edits)
}
