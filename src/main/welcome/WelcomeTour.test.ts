import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { WelcomeTour } from './WelcomeTour'

let root: string
let shipped: string
let tour: WelcomeTour

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'asta-welcome-'))
  shipped = join(root, 'resources')
  await mkdir(shipped)
  await writeFile(join(shipped, 'Welcome.md'), '# Welcome\n')
  await writeFile(join(shipped, 'icon.png'), Buffer.from([1, 2, 3]))
  tour = new WelcomeTour(join(root, 'user', 'welcome'), join(shipped, 'Welcome.md'), [
    join(shipped, 'icon.png')
  ])
})

afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

describe('WelcomeTour', () => {
  it('puts the copy in its folder, under the shipped name', () => {
    expect(tour.path).toBe(join(root, 'user', 'welcome', 'Welcome.md'))
  })

  it('copies the tour and its assets, creating the folder', async () => {
    expect(await tour.writeFreshCopy()).toBe(tour.path)
    expect(await readFile(tour.path, 'utf8')).toBe('# Welcome\n')
    expect([...(await readFile(join(root, 'user', 'welcome', 'icon.png')))]).toEqual([1, 2, 3])
  })

  it('replaces a copy that was edited', async () => {
    await tour.writeFreshCopy()
    await writeFile(tour.path, '# Welcome\n\n- [x] done\n')
    await tour.writeFreshCopy()
    expect(await readFile(tour.path, 'utf8')).toBe('# Welcome\n')
  })
})
