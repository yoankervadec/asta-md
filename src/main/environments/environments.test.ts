import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { EnvironmentService } from './EnvironmentService'
import { findFolderEnvironment, setFolderEnvironment } from './folderEnvironment'

let root: string

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'asta-env-'))
})

afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

describe('findFolderEnvironment', () => {
  it('uses the nearest .asta.json above the file', async () => {
    await mkdir(join(root, 'course', 'week3'), { recursive: true })
    await writeFile(join(root, 'course', '.asta.json'), '// comment\n{ "env": "lecture", }')
    expect(await findFolderEnvironment(join(root, 'course', 'week3', 'notes.md'))).toBe('lecture')
    expect(await findFolderEnvironment(join(root, 'course', 'notes.md'))).toBe('lecture')
  })

  it('lets a nearer file without "env" opt out', async () => {
    await mkdir(join(root, 'course', 'drafts'), { recursive: true })
    await writeFile(join(root, 'course', '.asta.json'), '{ "env": "lecture" }')
    await writeFile(join(root, 'course', 'drafts', '.asta.json'), '{}')
    expect(await findFolderEnvironment(join(root, 'course', 'drafts', 'a.md'))).toBeNull()
  })

  it('returns null when no folder has one', async () => {
    // tmpdir's parents are not expected to hold a .asta.json.
    expect(await findFolderEnvironment(join(root, 'a.md'))).toBeNull()
  })
})

describe('setFolderEnvironment', () => {
  const config = (...parts: string[]): string => join(root, ...parts, '.asta.json')
  const exists = (path: string): Promise<boolean> =>
    readFile(path).then(
      () => true,
      () => false
    )

  it('creates the file, then updates it keeping other keys and comments', async () => {
    await setFolderEnvironment(root, 'lecture')
    expect(await readFile(config(), 'utf8')).toBe('{\n  "env": "lecture"\n}\n')

    await writeFile(config(), '// course notes\n{\n  "env": "lecture",\n  "other": 1\n}\n')
    await setFolderEnvironment(root, 'journal')
    expect(await readFile(config(), 'utf8')).toBe(
      '// course notes\n{\n  "env": "journal",\n  "other": 1\n}\n'
    )
    expect(await findFolderEnvironment(join(root, 'a.md'))).toBe('journal')
  })

  it('removes the key, and the file once empty', async () => {
    await writeFile(config(), '{ "env": "lecture", "other": 1 }')
    await setFolderEnvironment(root, null)
    expect(JSON.parse(await readFile(config(), 'utf8'))).toEqual({ other: 1 })

    await writeFile(config(), '{ "env": "lecture" }')
    await setFolderEnvironment(root, null)
    expect(await exists(config())).toBe(false)
    await setFolderEnvironment(root, null) // no file, nothing to do
    expect(await exists(config())).toBe(false)
  })

  it('opts out of a parent default with an empty object', async () => {
    await mkdir(join(root, 'drafts'))
    await writeFile(config(), '{ "env": "lecture" }')
    await setFolderEnvironment(join(root, 'drafts'), null)
    expect(await readFile(config('drafts'), 'utf8')).toBe('{}\n')
    expect(await findFolderEnvironment(join(root, 'drafts', 'a.md'))).toBeNull()

    await setFolderEnvironment(join(root, 'drafts'), 'journal')
    await setFolderEnvironment(join(root, 'drafts'), null)
    expect((await readFile(config('drafts'), 'utf8')).replace(/\s/g, '')).toBe('{}')
  })

  it('treats an empty file as {} and refuses one that is not an object', async () => {
    await writeFile(config(), '')
    await setFolderEnvironment(root, 'lecture')
    expect(await findFolderEnvironment(join(root, 'a.md'))).toBe('lecture')

    await writeFile(config(), '["lecture"]')
    await expect(setFolderEnvironment(root, 'journal')).rejects.toThrow(/not a JSON object/)
    expect(await readFile(config(), 'utf8')).toBe('["lecture"]')
  })
})

describe('EnvironmentService', () => {
  it('creates, lists and loads environments', async () => {
    const service = new EnvironmentService(join(root, 'environments'))
    expect(await service.list()).toEqual([])
    expect(await service.get('lecture')).toBeUndefined()

    await service.create('lecture')
    await service.create('journal')
    expect(await service.list()).toEqual(['journal', 'lecture'])

    const lecture = await service.get('lecture')
    expect(lecture?.name).toBe('lecture')
    // The starter settings.json is all comments: it changes nothing.
    expect(lecture?.overrides).toEqual({})
    service.dispose()
  })

  it('reads valid overrides and drops invalid ones', async () => {
    const directory = join(root, 'environments', 'lecture')
    await mkdir(directory, { recursive: true })
    await writeFile(
      join(directory, 'settings.json'),
      '{ "editor.fontSize": 18, "editor.maxWidth": -1, "nope": true }'
    )
    const service = new EnvironmentService(join(root, 'environments'))
    const lecture = await service.get('lecture')
    expect(lecture?.overrides).toEqual({ 'editor.fontSize': 18 })
    service.dispose()
  })

  it('never touches a path outside its folder', async () => {
    const service = new EnvironmentService(join(root, 'environments'))
    expect(await service.get('..')).toBeUndefined()
    await expect(service.create('../escape')).rejects.toThrow()
    service.dispose()
  })
})
