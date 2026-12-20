import { access, mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  isValidComponentName,
  type ComponentLanguage
} from '@shared/components/ComponentDefinition'
import { componentTemplate } from './templates'

const EXTENSION: Record<ComponentLanguage, string> = { markdown: 'md', html: 'html' }

/**
 * Creates `<directory>/<Name>.<md|html>` from the template, and returns its path.
 * Never overwrites: if the folder already defines the component (in either
 * language), returns that file instead.
 */
export async function createComponentFile(
  directory: string,
  name: string,
  language: ComponentLanguage
): Promise<string> {
  if (!isValidComponentName(name)) throw new Error(`Invalid component name "${name}"`)
  for (const extension of Object.values(EXTENSION)) {
    const existing = join(directory, `${name}.${extension}`)
    if (await exists(existing)) return existing
  }
  await mkdir(directory, { recursive: true })
  const path = join(directory, `${name}.${EXTENSION[language]}`)
  await writeFile(path, componentTemplate(name, language), { flag: 'wx' })
  return path
}

async function exists(path: string): Promise<boolean> {
  try {
    await access(path)
    return true
  } catch {
    return false
  }
}
