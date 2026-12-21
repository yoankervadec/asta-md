import { describe, expect, it } from 'vitest'
import { decodeLinkPath, encodeLinkPath, typedDestination } from './linkDestination'

describe('typedDestination', () => {
  it('finds a link destination right after "]("', () => {
    expect(typedDestination('See [notes](')).toEqual({ from: 12, image: false, path: '' })
    expect(typedDestination('See [notes](dir/no')).toEqual({
      from: 12,
      image: false,
      path: 'dir/no'
    })
  })

  it('tells images from links', () => {
    expect(typedDestination('![a photo](as')?.image).toBe(true)
    expect(typedDestination('![a [nested] photo](')?.image).toBe(true)
    expect(typedDestination('\\![not an image](')?.image).toBe(false)
    expect(typedDestination('text](')?.image).toBe(false)
  })

  it('splits the anchor from the path', () => {
    expect(typedDestination('[a](#get')).toEqual({
      from: 4,
      image: false,
      path: '',
      fragment: { from: 5, text: 'get' }
    })
    expect(typedDestination('[a](b.md#')).toEqual({
      from: 4,
      image: false,
      path: 'b.md',
      fragment: { from: 9, text: '' }
    })
  })

  it('finds a reference definition', () => {
    expect(typedDestination('[ref]: notes/to')).toEqual({ from: 7, image: false, path: 'notes/to' })
    expect(typedDestination('   [r]:')).toEqual({ from: 7, image: false, path: '' })
  })

  it('leaves everything else alone', () => {
    expect(typedDestination('no link here')).toBeUndefined()
    expect(typedDestination('[a](b) and more')).toBeUndefined()
    expect(typedDestination('[a](<with space')).toBeUndefined()
    expect(typedDestination('[a](b c')).toBeUndefined()
    expect(typedDestination('a \\](')).toBeUndefined()
    expect(typedDestination('    [r]: code')).toBeUndefined()
  })
})

describe('encodeLinkPath', () => {
  it('encodes each part, keeping the slashes', () => {
    expect(encodeLinkPath('My Notes/a (b).md')).toBe('My%20Notes/a%20%28b%29.md')
  })

  it('round-trips through decodeLinkPath', () => {
    expect(decodeLinkPath(encodeLinkPath('é è/x (y).png'))).toBe('é è/x (y).png')
    expect(decodeLinkPath('100%')).toBe('100%')
  })
})
