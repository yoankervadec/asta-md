import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { EMPTY_APP_STATE, parseAppState } from './appState'
import { AppStateStore } from './AppStateStore'
import { describeRecentFile, RecentFiles } from './RecentFiles'

let root: string

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'asta-state-'))
})

afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

/** Lets the store's write timer fire, then waits for the write. */
async function written(store: AppStateStore): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 5))
  await store.whenWritten()
}

describe('parseAppState', () => {
  it('starts empty from invalid JSON or a non-object', () => {
    expect(parseAppState('{ nope')).toEqual(EMPTY_APP_STATE)
    expect(parseAppState('[1, 2]')).toEqual(EMPTY_APP_STATE)
    expect(parseAppState('null')).toEqual(EMPTY_APP_STATE)
  })

  it('keeps the valid fields and empties the invalid ones', () => {
    const state = parseAppState(
      JSON.stringify({
        lastOpenFolder: '/notes',
        recentFiles: 'not a list',
        session: [{ path: '/a.md', bounds: { x: 1, y: 2, width: 300, height: 200 } }],
        quitTime: 'yesterday',
        unknown: true
      })
    )
    expect(state).toEqual({
      lastOpenFolder: '/notes',
      recentFiles: [],
      session: [{ path: '/a.md', bounds: { x: 1, y: 2, width: 300, height: 200 }, pinned: false }],
      quitTime: null
    })
  })
})

describe('AppStateStore', () => {
  it('starts empty without a file', async () => {
    const store = new AppStateStore(join(root, 'state.json'))
    await store.initialize()
    expect(store.current).toEqual(EMPTY_APP_STATE)
  })

  it('writes changes after a pause, and reads them back', async () => {
    const path = join(root, 'state.json')
    const store = new AppStateStore(path, 0)
    store.update({ lastOpenFolder: '/notes' })
    await written(store)

    const again = new AppStateStore(path)
    await again.initialize()
    expect(again.current.lastOpenFolder).toBe('/notes')
  })

  it('writes at once on flush, and nothing after', async () => {
    const path = join(root, 'sub', 'state.json')
    const store = new AppStateStore(path, 10_000)
    store.update({ quitTime: 42 })
    store.flush()
    expect(parseAppState(await readFile(path, 'utf8')).quitTime).toBe(42)

    store.update({ quitTime: 43 })
    await written(store)
    expect(parseAppState(await readFile(path, 'utf8')).quitTime).toBe(42)
  })
})

describe('RecentFiles', () => {
  async function setup(): Promise<{ recent: RecentFiles; store: AppStateStore; added: string[] }> {
    const store = new AppStateStore(join(root, 'state.json'), 10_000)
    const added: string[] = []
    return { recent: new RecentFiles(store, (path) => added.push(path), 3), store, added }
  }

  it('puts the latest first, without duplicates, up to the limit', async () => {
    const { recent, store, added } = await setup()
    for (const name of ['a', 'b', 'c', 'a', 'd']) recent.add(`/${name}.md`)
    expect(store.current.recentFiles).toEqual(['/d.md', '/a.md', '/c.md'])
    expect(added).toHaveLength(5)
  })

  it('lists only files that exist, and forgets the others', async () => {
    const { recent, store } = await setup()
    const kept = join(root, 'kept.md')
    await writeFile(kept, '# Kept')
    recent.add(join(root, 'gone.md'))
    recent.add(kept)
    expect(await recent.list()).toEqual([kept])
    expect(store.current.recentFiles).toEqual([kept])
  })

  it('removes a file', async () => {
    const { recent, store } = await setup()
    recent.add('/a.md')
    recent.add('/b.md')
    recent.remove('/a.md')
    expect(store.current.recentFiles).toEqual(['/b.md'])
  })
})

describe('describeRecentFile', () => {
  it('shortens the home folder to ~', () => {
    expect(describeRecentFile('/Users/me/notes/a.md', '/Users/me')).toEqual({
      path: '/Users/me/notes/a.md',
      name: 'a.md',
      folder: '~/notes'
    })
    expect(describeRecentFile('/Users/me/a.md', '/Users/me').folder).toBe('~')
  })

  it('leaves other folders alone, including look-alikes of home', () => {
    expect(describeRecentFile('/Users/meg/a.md', '/Users/me').folder).toBe('/Users/meg')
    expect(describeRecentFile('/tmp/a.md', '/Users/me').folder).toBe('/tmp')
  })
})
