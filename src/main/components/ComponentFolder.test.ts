import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ComponentFolder } from './ComponentFolder'

let root: string
let folder: ComponentFolder | undefined

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'asta-components-'))
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
})

afterEach(async () => {
  folder?.dispose()
  folder = undefined
  vi.restoreAllMocks()
  await rm(root, { recursive: true, force: true })
})

async function open(create = false): Promise<ComponentFolder> {
  folder = new ComponentFolder(join(root, 'components'), 'components', create)
  await folder.initialize()
  return folder
}

/** Resolves on the folder's next change (file watching is asynchronous). */
function nextChange(target: ComponentFolder): Promise<void> {
  return new Promise((resolve) => {
    const dispose = target.onDidChange(() => {
      dispose()
      resolve()
    })
  })
}

const names = (target: ComponentFolder): string[] => target.current.map((s) => s.name)

describe('ComponentFolder', () => {
  it('reads component files, sorted, and skips the rest', async () => {
    const directory = join(root, 'components')
    await mkdir(directory)
    await writeFile(join(directory, 'Note.html'), '<aside>{{ children }}</aside>')
    await writeFile(join(directory, 'Header.md'), '# {{ title }}')
    await writeFile(join(directory, 'footer.md'), 'lowercase: not a component')
    await writeFile(join(directory, 'Notes.txt'), 'other extension')
    await mkdir(join(directory, 'Folder.md'))

    const target = await open()
    expect(target.current).toEqual([
      { name: 'Header', language: 'markdown', text: '# {{ title }}' },
      { name: 'Note', language: 'html', text: '<aside>{{ children }}</aside>' }
    ])
    expect(console.warn).toHaveBeenCalledWith(
      expect.stringContaining("footer.md: a component's name starts with a capital")
    )
  })

  it('keeps one file when two define the same component, and says so', async () => {
    const directory = join(root, 'components')
    await mkdir(directory)
    await writeFile(join(directory, 'Header.md'), 'md')
    await writeFile(join(directory, 'Header.html'), 'html')
    const target = await open()
    expect(target.current).toEqual([{ name: 'Header', language: 'html', text: 'html' }])
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('Header.md: ignored'))
  })

  it('reports problems in a file', async () => {
    const directory = join(root, 'components')
    await mkdir(directory)
    await writeFile(join(directory, 'Bad.md'), '---\nparams: [\n---\nbody')
    await open()
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('Bad: The front matter'))
  })

  it('creates the folder when asked, and reloads when a file changes', async () => {
    const target = await open(true)
    expect(target.current).toEqual([])

    const changed = nextChange(target)
    await writeFile(join(root, 'components', 'Tag.html'), '<b>{{ label }}</b>')
    await changed
    expect(names(target)).toEqual(['Tag'])
  })

  it('picks up a folder created after it started', async () => {
    const target = await open()
    expect(target.current).toEqual([])

    const changed = nextChange(target)
    await mkdir(join(root, 'components'))
    await writeFile(join(root, 'components', 'Late.md'), 'late')
    await changed
    expect(names(target)).toEqual(['Late'])
  })
})
