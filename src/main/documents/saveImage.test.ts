import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { fileName, saveImage } from './saveImage'

const NOW = new Date(2026, 11, 20, 15, 30, 12)
const png = (name: string): { name: string; type: string; data: Uint8Array } => ({
  name,
  type: 'image/png',
  data: new Uint8Array([1, 2, 3])
})

describe('fileName', () => {
  it('keeps a dropped file name, made safe', () => {
    expect(fileName(png('My Photo (1).PNG'), NOW)).toEqual({
      stem: 'My-Photo-1',
      extension: '.png'
    })
  })

  it('dates a pasted screenshot', () => {
    expect(fileName(png('image.png'), NOW).stem).toBe('pasted-2026-12-20-153012')
    expect(fileName({ name: '', type: 'image/jpeg', data: new Uint8Array() }, NOW)).toEqual({
      stem: 'pasted-2026-12-20-153012',
      extension: '.jpg'
    })
  })
})

describe('saveImage', () => {
  let root: string
  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'asta-images-'))
  })
  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it('saves in the folder next to the document and returns a relative link', async () => {
    const link = await saveImage(join(root, 'notes.md'), 'assets', png('a b.png'), NOW)
    expect(link).toBe('assets/a-b.png')
    expect([...(await readFile(join(root, 'assets', 'a-b.png')))]).toEqual([1, 2, 3])
  })

  it('never overwrites: a taken name gets a number', async () => {
    const document = join(root, 'notes.md')
    await saveImage(document, 'assets', png('x.png'), NOW)
    expect(await saveImage(document, 'assets', png('x.png'), NOW)).toBe('assets/x-1.png')
    expect(await saveImage(document, 'assets', png('x.png'), NOW)).toBe('assets/x-2.png')
  })

  it('saves beside the document with an empty folder, and encodes the link', async () => {
    expect(await saveImage(join(root, 'notes.md'), '', png('été.png'), NOW)).toBe(
      encodeURIComponent('été') + '.png'
    )
  })
})
