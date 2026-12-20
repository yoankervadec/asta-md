import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DocumentResources } from '@shared/preview/DocumentResources'
import { filePathOf, readImageAsDataUrl } from './DocumentResourceProtocol'

describe('filePathOf', () => {
  // As markdown-it writes it: link destinations come percent-encoded.
  it('gives back the file a resolved image names', () => {
    const resources = new DocumentResources('/Users/me/a #1/doc.md')
    expect(filePathOf(resources.resolve('img/100%25%20cat.png'))).toBe(
      '/Users/me/a #1/img/100% cat.png'
    )
  })

  it('names no file for another host or a malformed URL', () => {
    expect(filePathOf('asta-resource://elsewhere/etc/passwd')).toBeNull()
    expect(filePathOf('not a url')).toBeNull()
  })
})

describe('readImageAsDataUrl', () => {
  it('embeds an image the document shows', async () => {
    const folder = await mkdtemp(join(tmpdir(), 'asta-image-'))
    await writeFile(join(folder, 'dot.png'), Buffer.from([1, 2, 3]))
    const resources = new DocumentResources(join(folder, 'doc.md'))
    expect(await readImageAsDataUrl(resources.resolve('dot.png'))).toBe(
      'data:image/png;base64,AQID'
    )
  })

  it('embeds nothing that is not an image, or not there', async () => {
    const folder = await mkdtemp(join(tmpdir(), 'asta-image-'))
    await writeFile(join(folder, 'notes.txt'), 'secret')
    const resources = new DocumentResources(join(folder, 'doc.md'))
    expect(await readImageAsDataUrl(resources.resolve('notes.txt'))).toBeNull()
    expect(await readImageAsDataUrl(resources.resolve('missing.png'))).toBeNull()
  })
})
