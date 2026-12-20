import { describe, expect, it } from 'vitest'
import { DocumentResources } from '@shared/preview/DocumentResources'
import { filePathOf } from './DocumentResourceProtocol'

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
