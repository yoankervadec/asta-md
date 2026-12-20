import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { ENVIRONMENT_KEY, FOLDER_CONFIG_FILE } from '@shared/environments/environments'
import { parseSettingsText, reportSettingsProblems } from '../settings/parseSettingsText'

/**
 * The folder default for a document: the `env` of the nearest `.asta.json`,
 * looking in the document's folder, then its parent, up to the root (the same
 * rule as .editorconfig). The nearest file wins even if it sets no `env`, so a
 * subfolder can opt out of its parent's default with `{}`.
 */
export async function findFolderEnvironment(filePath: string): Promise<string | null> {
  let directory = dirname(filePath)
  for (;;) {
    const configPath = join(directory, FOLDER_CONFIG_FILE)
    const text = await readFile(configPath, 'utf8').catch(() => undefined)
    if (text !== undefined) return environmentIn(text, configPath)
    const parent = dirname(directory)
    if (parent === directory) return null
    directory = parent
  }
}

function environmentIn(text: string, configPath: string): string | null {
  const { raw, problems } = parseSettingsText(text)
  reportSettingsProblems(configPath, problems)
  if (typeof raw !== 'object' || raw === null) return null
  const value = (raw as Record<string, unknown>)[ENVIRONMENT_KEY]
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null
}
