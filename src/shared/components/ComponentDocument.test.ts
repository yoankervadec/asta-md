import { describe, expect, it } from 'vitest'
import { ComponentDefinition } from './ComponentDefinition'
import {
  callAt,
  checkDocument,
  completionContextAt,
  hoverAt,
  openingTagBefore,
  scanDocument
} from './ComponentDocument'
import { ComponentSet } from './ComponentSet'

const components = new ComponentSet([
  ComponentDefinition.parse('Box', 'html', '<div>{{ children }}</div>').definition,
  ComponentDefinition.parse('Tag', 'html', '---\nparams:\n  label:\n---\n<b>{{ label }}</b>')
    .definition
])

describe('scanDocument', () => {
  it('finds nested calls with document offsets, and skips the front matter', () => {
    const text = '---\nnote: <Tag />\n---\n<Box>\nA <Tag label="x" />\n</Box>'
    const { calls } = scanDocument(text)
    expect(calls.map((c) => [c.name, text.slice(c.from, c.to)])).toEqual([
      ['Box', '<Box>\nA <Tag label="x" />\n</Box>'],
      ['Tag', '<Tag label="x" />']
    ])
    const tag = calls[1]
    expect(text.slice(tag.nameFrom, tag.nameTo)).toBe('Tag')
    expect(text.slice(tag.attributes[0].from, tag.attributes[0].to)).toBe('label="x"')
  })
})

describe('checkDocument', () => {
  const messages = (text: string): string[][] =>
    checkDocument(text, components).map((p) => [p.severity, p.message, text.slice(p.from, p.to)])

  it('checks calls inside children', () => {
    expect(messages('<Box>\n<Tag lable="x" />\n</Box>')).toEqual([
      ['error', '<Tag> needs "label".', 'Tag'],
      ['warning', '<Tag> has no parameter "lable".', 'lable="x"']
    ])
  })

  it('reports broken tags only for known components', () => {
    expect(messages('In Java, a List<String> holds text. <Box>')).toEqual([
      ['error', '<Box> is never closed: end it with </Box> or write <Box />.', 'Box']
    ])
    expect(messages('<Unknown> and <Other />')).toEqual([
      ['warning', 'Unknown component <Other>.', 'Other']
    ])
  })
})

describe('callAt', () => {
  it('finds the innermost opening tag under a position', () => {
    const text = '<Box>\nA <Tag label="x" />\n</Box>'
    const { calls } = scanDocument(text)
    expect(callAt(calls, text.indexOf('Box'))?.name).toBe('Box')
    expect(callAt(calls, text.indexOf('label'))?.name).toBe('Tag')
    expect(callAt(calls, text.indexOf('A '))).toBeUndefined() // In the children, not a tag.
  })
})

describe('completionContextAt', () => {
  it('offers names after "<" and a capital', () => {
    expect(completionContextAt('Text <', 10)).toEqual({ kind: 'name', from: 16 })
    expect(completionContextAt('Text <He', 10)).toEqual({ kind: 'name', from: 16 })
    expect(completionContextAt('Text <he', 10)).toBeUndefined() // HTML
  })

  it('offers attributes between attributes, knowing the ones given', () => {
    expect(completionContextAt('<Tag ', 0)).toEqual({
      kind: 'attribute',
      from: 5,
      component: 'Tag',
      given: []
    })
    expect(completionContextAt(`<Tag label="a b" n=4 compact la`, 0)).toEqual({
      kind: 'attribute',
      from: 29,
      component: 'Tag',
      given: ['label', 'n', 'compact']
    })
  })

  it('stays quiet inside a value and after the tag', () => {
    expect(completionContextAt('<Tag label="a ', 0)).toBeUndefined()
    expect(completionContextAt('<Tag label="a" />', 0)).toBeUndefined()
    expect(completionContextAt('<Tag label="a"> text ', 0)).toBeUndefined()
  })
})

describe('hoverAt', () => {
  const text = '<Box>\n<Tag label="x" other="y" />\n<Nope />\n</Box>'
  const { calls } = scanDocument(text)
  const hover = (marker: string, offset = 1): string | undefined => {
    const found = hoverAt(calls, components, text.indexOf(marker) + offset)
    if (!found) return undefined
    const what = found.param
      ? `${found.definition.name}.${found.param.name}`
      : found.definition.name
    return `${what} @ ${text.slice(found.from, found.to)}`
  }

  it("shows a known component over its tag's name", () => {
    expect(hover('Tag')).toBe('Tag @ Tag')
    expect(hover('Box')).toBe('Box @ Box')
  })

  it('shows a parameter over its attribute', () => {
    expect(hover('label=', 7)).toBe('Tag.label @ label="x"')
  })

  it('shows nothing over unknown components or attributes, or elsewhere', () => {
    expect(hover('Nope')).toBeUndefined()
    expect(hover('other')).toBeUndefined()
    expect(hover('</Box>', 3)).toBeUndefined()
  })
})

describe('openingTagBefore', () => {
  it('names the component whose opening tag the cursor ends', () => {
    expect(openingTagBefore('Text <Callout')).toBe('Callout')
    expect(openingTagBefore('<Callout title="a > b" type=tip compact ')).toBe('Callout')
    expect(openingTagBefore('<Missing')).toBe('Missing')
  })

  it('gives nothing for a self-closing tag, HTML, a closing tag or prose', () => {
    expect(openingTagBefore('<Callout /')).toBeUndefined()
    expect(openingTagBefore('<Callout title=x/')).toBeUndefined()
    expect(openingTagBefore('<details')).toBeUndefined()
    expect(openingTagBefore('</Callout')).toBeUndefined()
    expect(openingTagBefore('<Callout title="unfinished')).toBeUndefined()
    expect(openingTagBefore('a < b')).toBeUndefined()
    expect(openingTagBefore('no tag')).toBeUndefined()
  })
})
