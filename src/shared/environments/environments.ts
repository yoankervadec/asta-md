/*
 * Environments: named kinds of document ("lecture", "journal"...) with their own
 * settings and stylesheet (and, later, components). A document picks one with
 * `env: lecture` in its front matter; otherwise the nearest `.asta.json` above
 * it can give a default for a whole folder tree.
 */

/** Front matter key naming a document's environment, and key in `.asta.json`. */
export const ENVIRONMENT_KEY = 'env'

/** Folder default file, looked up from the document's folder towards the root. */
export const FOLDER_CONFIG_FILE = '.asta.json'

/**
 * An environment's name is also its folder name, so it must be safe as one on
 * every OS: letters, digits, spaces, "-" and "_", starting with a letter or digit
 * (so never "." or ".."). Case is kept as typed.
 */
const NAME = /^[\p{L}\p{N}][\p{L}\p{N} _-]{0,63}$/u

export function isValidEnvironmentName(name: string): boolean {
  return NAME.test(name) && name === name.trim()
}
