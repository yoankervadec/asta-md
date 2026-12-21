import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { listLinkableFiles, readLinkHeadings } from './linkSuggestions'

let folder: string

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'asta-links-'))
  for (const path of [
    'doc.md',
    'b.md',
    'a photo.png',
    'notes.txt',
    'sub/deep.md',
    '.hidden/secret.md',
    '.env',
    'node_modules/pkg/readme.md'
  ]) {
    await mkdir(join(folder, path, '..'), { recursive: true })
    await writeFile(join(folder, path), '# Title\n')
  }
})

afterEach(async () => {
  await rm(folder, { recursive: true, force: true })
})

describe('listLinkableFiles', () => {
  it('lists files nearest first, without hidden ones or the document', async () => {
    expect(await listLinkableFiles(folder, join(folder, 'doc.md'))).toEqual([
      { path: 'a photo.png', kind: 'image' },
      { path: 'b.md', kind: 'markdown' },
      { path: 'notes.txt', kind: 'other' },
      { path: 'sub/deep.md', kind: 'markdown' }
    ])
  })

  it('stops at the limits', async () => {
    const files = await listLinkableFiles(folder, null, { files: 2, entries: 100 })
    expect(files.map((f) => f.path)).toEqual(['a photo.png', 'b.md'])
    const few = await listLinkableFiles(folder, null, { files: 100, entries: 3 })
    expect(few.map((f) => f.path)).toEqual(['a photo.png'])
  })
})

describe('readLinkHeadings', () => {
  it("reads a Markdown file's headings with their anchors", async () => {
    await writeFile(join(folder, 'b.md'), '---\ntitle: x\n---\n# Getting Started!\n\n## Notes')
    expect(await readLinkHeadings(join(folder, 'b.md'))).toEqual([
      { level: 1, text: 'Getting Started!', anchor: 'getting-started' },
      { level: 2, text: 'Notes', anchor: 'notes' }
    ])
  })

  it('reads nothing else', async () => {
    expect(await readLinkHeadings(join(folder, 'notes.txt'))).toBeNull()
    expect(await readLinkHeadings(join(folder, 'missing.md'))).toBeNull()
  })
})
