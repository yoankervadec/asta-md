import { parse as parseJsonc, printParseErrorCode, type ParseError } from 'jsonc-parser'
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

/** Problems go to the terminal for now. Later they can be shown in the window. */
export function reportSettingsProblems(source: string, problems: readonly SettingsProblem[]): void {
  for (const p of problems) {
    console.warn(`[settings] ${source}: ${p.key ? `"${p.key}": ` : ''}${p.message}`)
  }
}
