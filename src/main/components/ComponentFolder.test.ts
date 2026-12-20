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

/** Resolves true on the folder's next change, false if none comes within `timeoutMs`. */
function nextChange(target: ComponentFolder, timeoutMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      dispose()
      resolve(false)
    }, timeoutMs)
    const dispose = target.onDidChange(() => {
      clearTimeout(timer)
      dispose()
      resolve(true)
    })
  })
}

/**
 * Makes a change on disk (`act`) and waits for the folder to report it, until `seen()` holds.
 *
 * Why not make the change once and wait: Node's fs.watch has no "ready" event, and on
 * macOS a watcher is not live when watch() returns. libuv runs one FSEvents stream per
 * process on its own thread, and rebuilds it whenever a watcher starts or closes; what
 * happens on disk meanwhile is never reported. A test that writes right after
 * initialize(), within milliseconds of the previous test closing its watchers, can
 * lose its write, and no wait is long enough. So the change is made again whenever a
 * wait for its event ends without it: once the stream is live, the next one is seen.
 */
async function untilSeen(
  target: ComponentFolder,
  act: () => Promise<void>,
  seen: () => boolean
): Promise<void> {
  for (let attempt = 0; attempt < 8; attempt++) {
    const changed = nextChange(target, 500)
    await act()
    await changed
    if (seen()) return
  }
  throw new Error('The folder never reported the change.')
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

    await untilSeen(
      target,
      () => writeFile(join(root, 'components', 'Tag.html'), '<b>{{ label }}</b>'),
      () => names(target).length > 0
    )
    expect(names(target)).toEqual(['Tag'])
  })

  it('picks up a folder created after it started', async () => {
    const target = await open()
    expect(target.current).toEqual([])

    // The parent watcher only sees the folder itself, so a retry creates it anew.
    const directory = join(root, 'components')
    await untilSeen(
      target,
      async () => {
        await rm(directory, { recursive: true, force: true })
        await mkdir(directory)
        await writeFile(join(directory, 'Late.md'), 'late')
      },
      () => names(target).length > 0
    )
    expect(names(target)).toEqual(['Late'])
  })
})
