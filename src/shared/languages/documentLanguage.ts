/**
 * The languages a document can be edited in. Markdown is the app's own; JSON and
 * CSS are there for the user's settings.json, .asta.json and stylesheets.
 * Ids are VS Code's, so `editorLangId == markdown` reads the same in keybindings.
 */
export type LanguageId = 'markdown' | 'json' | 'css'

const BY_EXTENSION: Record<string, LanguageId> = {
  json: 'json',
  jsonc: 'json',
  css: 'css'
}

/**
 * A document's language, from its file name. Everything else is Markdown,
 * including plain text and documents never saved.
 */
export function languageForPath(path: string | null): LanguageId {
  const name = path?.split(/[\\/]/).pop() ?? ''
  const dot = name.lastIndexOf('.')
  if (dot <= 0) return 'markdown'
  return BY_EXTENSION[name.slice(dot + 1).toLowerCase()] ?? 'markdown'
}
