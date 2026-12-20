import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ComponentDefinition } from '@shared/components/ComponentDefinition'
import { createComponentFile } from './createComponentFile'
import { componentTemplate } from './templates'

let root: string

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'asta-new-component-'))
})

afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

describe('componentTemplate', () => {
  it.each(['html', 'markdown'] as const)('is a working %s component', (language) => {
    const parsed = ComponentDefinition.parse(
      'CourseHeader',
      language,
      componentTemplate('CourseHeader', language)
    )
    expect(parsed.problems).toEqual([])
    const { definition } = parsed
    expect([...definition.params.keys()]).toEqual(['title'])
    expect(definition.description).toBe('What <CourseHeader> is for')
    expect(definition.template.slots).toEqual(['title', 'children'])
    expect(definition.template.source).not.toContain('#') // The guide stays in the front matter.
  })

  it('names the CSS class after the component', () => {
    const definition = ComponentDefinition.parse(
      'CourseHeader',
      'html',
      componentTemplate('CourseHeader', 'html')
    ).definition
    expect(definition.styles[0]).toMatch(/^\.course-header \{/)
    expect(definition.template.source).toContain('class="course-header"')
  })
})

describe('createComponentFile', () => {
  it('creates the folder and the file', async () => {
    const directory = join(root, 'components')
    const path = await createComponentFile(directory, 'Note', 'markdown')
    expect(path).toBe(join(directory, 'Note.md'))
    expect(await readFile(path, 'utf8')).toBe(componentTemplate('Note', 'markdown'))
  })

  it('returns the existing file, in either language, without touching it', async () => {
    await writeFile(join(root, 'Note.html'), 'mine')
    const path = await createComponentFile(root, 'Note', 'markdown')
    expect(path).toBe(join(root, 'Note.html'))
    expect(await readFile(path, 'utf8')).toBe('mine')
  })

  it('refuses names that cannot be components', async () => {
    await expect(createComponentFile(root, 'note', 'html')).rejects.toThrow(/Invalid/)
    await expect(createComponentFile(root, '../Escape', 'html')).rejects.toThrow(/Invalid/)
  })
})
