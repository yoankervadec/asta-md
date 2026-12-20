import { describe, expect, it } from 'vitest'
import { HeadingSlugger, slugify } from './headingSlug'

describe('slugify', () => {
  it('lower-cases, drops punctuation and joins words with hyphens', () => {
    expect(slugify('Getting Started!')).toBe('getting-started')
    expect(slugify('What is `npm run dev`?')).toBe('what-is-npm-run-dev')
  })

  it('keeps accents, digits, hyphens and underscores', () => {
    expect(slugify('Étape 2 : la_suite - fin')).toBe('étape-2--la_suite---fin')
  })
})

describe('HeadingSlugger', () => {
  it('numbers repeated headings', () => {
    const slugger = new HeadingSlugger()
    expect(['Notes', 'Notes', 'Other', 'Notes'].map((t) => slugger.slug(t))).toEqual([
      'notes',
      'notes-1',
      'other',
      'notes-2'
    ])
  })

  it('skips a number already taken by a heading of that name', () => {
    const slugger = new HeadingSlugger()
    expect(['A 1', 'A', 'A'].map((t) => slugger.slug(t))).toEqual(['a-1', 'a', 'a-2'])
  })
})
