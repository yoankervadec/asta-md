import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { EnvironmentService } from './EnvironmentService'
import { findFolderEnvironment } from './findFolderEnvironment'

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
