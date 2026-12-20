import { describe, expect, it } from 'vitest'
import { DocumentResources, folderUrlOf } from './DocumentResources'

describe('folderUrlOf', () => {
  it('gives the folder of a POSIX path', () => {
    expect(folderUrlOf('/Users/me/notes/doc.md')).toBe('asta-resource://local/Users/me/notes/')
  })

  it('gives the folder of a Windows path, keeping the drive letter as is', () => {
    expect(folderUrlOf('C:\\Users\\me\\doc.md')).toBe('asta-resource://local/C:/Users/me/')
  })

  it('encodes folder names, so URL syntax in them stays a name', () => {
    expect(folderUrlOf('/tmp/a #1/100% ?/doc.md')).toBe(
      'asta-resource://local/tmp/a%20%231/100%25%20%3F/'
    )
  })

  it('places a document at the root', () => {
    expect(folderUrlOf('/doc.md')).toBe('asta-resource://local/')
  })

  it('cannot place relative and network paths', () => {
    expect(folderUrlOf('notes/doc.md')).toBeNull()
    expect(folderUrlOf('\\\\server\\share\\doc.md')).toBeNull()
  })
})

describe('DocumentResources', () => {
  const resources = new DocumentResources('/Users/me/notes/doc.md')

  it('resolves relative paths against the document folder', () => {
    expect(resources.resolve('figure.png')).toBe('asta-resource://local/Users/me/notes/figure.png')
    expect(resources.resolve('./img/a b.png')).toBe(
      'asta-resource://local/Users/me/notes/img/a%20b.png'
    )
    expect(resources.resolve('../shared/logo.svg')).toBe(
      'asta-resource://local/Users/me/shared/logo.svg'
    )
  })

  it('takes absolute paths from the root of the disk', () => {
    expect(resources.resolve('/Users/me/Pictures/cat.jpg')).toBe(
      'asta-resource://local/Users/me/Pictures/cat.jpg'
    )
  })

  it('reads file: URLs through the resource scheme', () => {
    expect(resources.resolve('file:///Users/me/cat.jpg')).toBe(
      'asta-resource://local/Users/me/cat.jpg'
    )
  })

  it('leaves web and data URLs, and other schemes, as they are', () => {
    for (const src of [
      'https://example.com/a.png',
      'http://example.com/a.png',
      'data:image/png;base64,AAAA',
      'mailto:me@example.com',
      '//example.com/a.png'
    ]) {
      expect(resources.resolve(src)).toBe(src)
    }
  })

  it('leaves relative paths alone in a document never saved', () => {
    expect(new DocumentResources(null).resolve('figure.png')).toBe('figure.png')
  })
})
