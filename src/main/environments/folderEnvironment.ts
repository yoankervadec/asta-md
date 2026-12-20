import { readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { applyEdits, modify } from 'jsonc-parser'
import { ENVIRONMENT_KEY, FOLDER_CONFIG_FILE } from '@shared/environments/environments'
import { parseSettingsText, reportSettingsProblems } from '../settings/parseSettingsText'

/*
 * Folder defaults: a `.asta.json` file ({ "env": "lecture" }) gives every document
 * in its folder and below an environment, unless the document's front matter
 * names one. The nearest file wins, as with .editorconfig.
 */

/**
 * The folder default for a document: the `env` of the nearest `.asta.json`,
 * looking in the document's folder, then its parent, up to the root. The nearest
 * file wins even if it sets no `env`, so a subfolder can opt out of its parent's
 * default with `{}`.
 */
export function findFolderEnvironment(filePath: string): Promise<string | null> {
  return nearestEnvironment(dirname(filePath))
}

/**
 * Sets the folder default of `directory` by writing its own `.asta.json`, keeping
 * any other keys and comments. With null, the folder gets no default:
 * the `env` key is removed, and the file too once empty, unless a parent folder
 * has a default, which an empty `{}` keeps from applying here.
 *
 * @throws if the existing file is not a JSON object (it is left untouched).
 */
export async function setFolderEnvironment(directory: string, name: string | null): Promise<void> {
  const configPath = join(directory, FOLDER_CONFIG_FILE)
  const existing = await readFile(configPath, 'utf8').catch(() => undefined)
  const blank = existing !== undefined && existing.trim() === ''
  if (existing !== undefined && !blank && !isObject(parseSettingsText(existing).raw)) {
    throw new Error(`${configPath} is not a JSON object; fix it or delete it first.`)
  }
  if (existing === undefined && name === null) {
    if ((await parentEnvironment(directory)) !== null) await writeFile(configPath, '{}\n')
    return
  }

  const text = existing === undefined || blank ? '{}\n' : existing
  const edits = modify(text, [ENVIRONMENT_KEY], name ?? undefined, {
    formattingOptions: { insertSpaces: true, tabSize: 2, eol: '\n' }
  })
  const updated = applyEdits(text, edits)

  const empty = updated.replace(/\s/g, '') === '{}'
  if (empty && (await parentEnvironment(directory)) === null) {
    if (existing !== undefined) await rm(configPath, { force: true })
    return
  }
  if (updated !== existing)
    await writeFile(configPath, updated.endsWith('\n') ? updated : `${updated}\n`)
}

async function nearestEnvironment(start: string): Promise<string | null> {
  let directory = start
  for (;;) {
    const configPath = join(directory, FOLDER_CONFIG_FILE)
    const text = await readFile(configPath, 'utf8').catch(() => undefined)
    if (text !== undefined) return environmentIn(text, configPath)
    const parent = dirname(directory)
    if (parent === directory) return null
    directory = parent
  }
}

/** The default `directory` would inherit without its own `.asta.json`. */
function parentEnvironment(directory: string): Promise<string | null> {
  const parent = dirname(directory)
  return parent === directory ? Promise.resolve(null) : nearestEnvironment(parent)
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function environmentIn(text: string, configPath: string): string | null {
  const { raw, problems } = parseSettingsText(text)
  reportSettingsProblems(configPath, problems)
  if (!isObject(raw)) return null
  const value = raw[ENVIRONMENT_KEY]
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null
}
