import { describe, expect, it } from 'vitest'
import { ComponentCallParser } from './ComponentCallParser'
import {
  ComponentDefinition,
  componentFileInfo,
  type ComponentLanguage
} from './ComponentDefinition'
import {
  ComponentExpander,
  type ExpandedDocument,
  type MarkdownRenderer
} from './ComponentExpander'
import { ComponentSet, layerComponentSources } from './ComponentSet'
import { Template } from './Template'

function component(
  name: string,
  text: string,
  language: ComponentLanguage = 'html'
): ComponentDefinition {
  const parsed = ComponentDefinition.parse(name, language, text)
  expect(parsed.problems).toEqual([])
  return parsed.definition
}

/**
 * Just enough Markdown for the tests: blocks split on blank lines, HTML blocks
 * kept, "# " headings, **bold**, and everything else a paragraph.
 */
const renderer: MarkdownRenderer = {
  render(markdown) {
    return markdown
      .split(/\n\s*\n/)
      .map((block) => block.trim())
      .filter((block) => block)
      .map((block) => {
        if (block.startsWith('<')) return block
        const inline = block.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
        if (block.startsWith('# ')) return `<h1>${inline.slice(2)}</h1>`
        return `<p>${inline}</p>`
      })
      .join('\n')
  }
}

describe('Template', () => {
  it('fills slots and lists the ones it could not', () => {
    const template = new Template('<h1>{{ title }}</h1> {{doc.author}} {{ nope }}')
    expect(template.slots).toEqual(['title', 'doc.author', 'nope'])
    const output = template.render((path) =>
      path.join('.') === 'title' ? 'Hi' : path[0] === 'doc' ? 'Ada' : undefined
    )
    expect(output).toEqual({ text: '<h1>Hi</h1> Ada ', unknown: ['nope'] })
  })

  it('leaves anything that is not a slot alone', () => {
    const text = '{{ a + b }} { x } {{}}'
    expect(new Template(text).render(() => 'X').text).toBe(text)
  })
})

describe('ComponentDefinition', () => {
  it('reads the file name', () => {
    expect(componentFileInfo('Header.md')).toEqual({ name: 'Header', language: 'markdown' })
    expect(componentFileInfo('Callout.HTML')).toEqual({ name: 'Callout', language: 'html' })
    expect(componentFileInfo('header.md')).toBeUndefined() // lowercase: an HTML tag
    expect(componentFileInfo('Header.txt')).toBeUndefined()
    expect(componentFileInfo('.md')).toBeUndefined()
  })

  it('reads parameters in all three forms', () => {
    const definition = component(
      'Header',
      [
        '---',
        'description: Course header',
        'params:',
        '  title:',
        '  date: ""',
        '  teacher: { default: "{{ doc.author }}", description: Who teaches }',
        '  level: { required: true }',
        '---',
        '<h1>{{ title }}</h1>'
      ].join('\n')
    )
    expect(definition.description).toBe('Course header')
    expect([...definition.params.values()]).toEqual([
      { name: 'title', required: true, defaultValue: '' },
      { name: 'date', required: false, defaultValue: '' },
      {
        name: 'teacher',
        required: false,
        defaultValue: '{{ doc.author }}',
        description: 'Who teaches'
      },
      { name: 'level', required: true, defaultValue: '', description: undefined }
    ])
    expect(definition.template.source).toBe('<h1>{{ title }}</h1>')
  })

  it('takes <style> blocks out of the body', () => {
    const definition = component(
      'Note',
      '<style>\n  .note { color: red; }\n</style>\n<div class="note" style="width: {{ width }}">x</div>'
    )
    expect(definition.styles).toEqual(['.note { color: red; }'])
    expect(definition.template.source).toBe('<div class="note" style="width: {{ width }}">x</div>')
  })

  it('reports what it cannot read, and keeps the rest', () => {
    const parsed = ComponentDefinition.parse(
      'Bad',
      'html',
      '---\nparams:\n  children: x\n  ok: 1\n  list: [1, 2]\n---\nbody'
    )
    expect(parsed.problems).toHaveLength(2)
    expect([...parsed.definition.params.keys()]).toEqual(['ok'])
    expect(parsed.definition.params.get('ok')?.defaultValue).toBe('1')

    const broken = ComponentDefinition.parse('Broken', 'html', '---\nparams: [\n---\nbody')
    expect(broken.problems[0]).toMatch(/not valid YAML/)
    expect(broken.definition.template.source).toBe('body')
  })
})

describe('ComponentCallParser', () => {
  const parser = new ComponentCallParser()

  it('reads a self-closing call and its attributes', () => {
    const text = `Intro <Header title="Week 3" date='Jan' compact note="a &quot;b&quot;" n=4 /> end`
    const { calls, problems } = parser.findInMarkdown(text)
    expect(problems).toEqual([])
    expect(calls).toHaveLength(1)
    const [call] = calls
    expect(text.slice(call.from, call.to)).toBe(
      `<Header title="Week 3" date='Jan' compact note="a &quot;b&quot;" n=4 />`
    )
    expect(text.slice(call.nameFrom, call.nameTo)).toBe('Header')
    expect(call.attributes.map((a) => [a.name, a.value])).toEqual([
      ['title', 'Week 3'],
      ['date', 'Jan'],
      ['compact', 'true'],
      ['note', 'a "b"'],
      ['n', '4']
    ])
    expect(text.slice(call.attributes[0].from, call.attributes[0].to)).toBe('title="Week 3"')
    expect(call.children).toBeUndefined()
    expect(call.block).toBe(false)
  })

  it('reads children, with nested calls of the same name', () => {
    const text = '<Box>\na <Box>b</Box> <Box /> c\n</Box>\n\nafter'
    const { calls } = parser.findInMarkdown(text)
    expect(calls).toHaveLength(1)
    expect(calls[0].children?.text).toBe('\na <Box>b</Box> <Box /> c\n')
    expect(calls[0].block).toBe(true)
    expect(text.slice(calls[0].to)).toBe('\n\nafter')
  })

  it('ignores HTML tags, code and comments', () => {
    const text = [
      '<div>html</div>',
      '',
      'Text `<Inline />`',
      '',
      '```',
      '<Fenced />',
      '```',
      '',
      '    <Indented />',
      '',
      '<!-- <Commented /> -->',
      '',
      '<Real />'
    ].join('\n')
    expect(parser.findInMarkdown(text).calls.map((c) => c.name)).toEqual(['Real'])
    expect(parser.findInHtml('<pre><Inside /></pre>').calls.map((c) => c.name)).toEqual(['Inside'])
  })

  it('reports unclosed and malformed tags', () => {
    const unclosed = parser.findInMarkdown('<Box>\ntext')
    expect(unclosed.calls).toEqual([])
    expect(unclosed.problems[0].message).toMatch(/never closed/)

    const malformed = parser.findInMarkdown('<Box title="x" !!! /> <Ok />')
    expect(malformed.problems).toHaveLength(1)
    expect(malformed.calls.map((c) => c.name)).toEqual(['Ok'])
  })
})

describe('ComponentSet', () => {
  const header = component('Header', '---\nparams:\n  title:\n  date: ""\n---\nglobal')
  const parser = new ComponentCallParser()

  it('lets an environment replace a global component', () => {
    const lecture = component('Header', 'lecture')
    const set = ComponentSet.layered(
      new ComponentSet([header, component('Note', 'n')]),
      new ComponentSet([lecture])
    )
    expect(set.get('Header')).toBe(lecture)
    expect(set.all().map((d) => d.name)).toEqual(['Header', 'Note'])
  })

  it('checks a call against the component', () => {
    const set = new ComponentSet([header])
    const check = (text: string): string[] =>
      set.check(parser.findInMarkdown(text).calls[0]).map((p) => `${p.severity}: ${p.message}`)
    expect(check('<Header title="a" />')).toEqual([])
    expect(check('<Header date="a" colour="b" />')).toEqual([
      'warning: <Header> has no parameter "colour".',
      'error: <Header> needs "title".'
    ])
    expect(check('<Footer />')).toEqual(['warning: Unknown component <Footer>.'])
  })
})

describe('ComponentExpander', () => {
  function expand(document: string, ...definitions: ComponentDefinition[]): ExpandedDocument {
    return new ComponentExpander(new ComponentSet(definitions), renderer).expand(document)
  }

  it('fills HTML components, escaping values, with defaults read from the front matter', () => {
    const header = component(
      'Header',
      '---\nparams:\n  title:\n  by: "{{ doc.author }}"\n---\n<header><h1>{{ title }}</h1><p>{{ by }}</p></header>'
    )
    const result = expand('---\nauthor: Ada & co\n---\n<Header title="<Week 3>" />\n\nText', header)
    expect(result.problems).toEqual([])
    expect(result.html).toBe(
      '<header><h1>&lt;Week 3&gt;</h1><p>Ada &amp; co</p></header>\n<p>Text</p>'
    )
  })

  it('splices Markdown components into the text, keeping their Markdown', () => {
    const title = component(
      'Title',
      '---\nparams:\n  text:\n---\n# {{ text }}\n\n**{{ doc.course }}**',
      'markdown'
    )
    const result = expand('---\ncourse: Physics\n---\n<Title text="Week 3" />\n\nBody', title)
    expect(result.html).toBe('<h1>Week 3</h1>\n<p><strong>Physics</strong></p>\n<p>Body</p>')
  })

  it('renders children to HTML for HTML components, and expands calls inside them', () => {
    const box = component('Box', '<div class="box">\n\n  {{ children }}\n\n</div>')
    const tag = component('Tag', '---\nparams:\n  label:\n---\n<b>{{ label }}</b>')
    const result = expand('<Box>\nSome **bold** and <Tag label="new" />.\n</Box>', box, tag)
    expect(result.problems).toEqual([])
    expect(result.html).toBe(
      '<div class="box">\n\n  <p>Some <strong>bold</strong> and <b>new</b>.</p>\n\n</div>'
    )
  })

  it('lets components call components, in either language', () => {
    const inner = component('Inner', '**inner**', 'markdown')
    const outer = component('Outer', '<section><Inner /></section>')
    expect(expand('<Outer />', inner, outer).html).toBe(
      '<section><p><strong>inner</strong></p></section>'
    )
  })

  it('adds each component styles once, in order of use', () => {
    const a = component('A', '<style>.a {}</style><i>a</i>')
    const b = component('B', '<style>.b {}</style><style>.b2 {}</style>b', 'markdown')
    expect(expand('<A /> <B /> <A />', a, b).styles).toEqual(['.a {}', '.b {}', '.b2 {}'])
  })

  it('reports problems in the document where they are, and the rest at the call', () => {
    const loop = component('Loop', '<Loop />')
    const typo = component('Typo', '{{ titel }}')
    const document = '---\nx: 1\n---\n<Missing />\n\n<Loop />\n\n<Typo />'
    const { problems, html } = expand(document, loop, typo)
    const at = (p: { from: number; to: number }): string => document.slice(p.from, p.to)
    expect(problems.map((p) => [p.message, at(p)])).toEqual([
      ['Unknown component <Missing>.', 'Missing'],
      ['In <Loop>: <Loop> calls itself (Loop > Loop).', '<Loop />'],
      ['<Typo> uses {{ titel }}, which it does not define.', 'Typo']
    ])
    expect(html.trim()).toBe('<p>&lt;Missing /></p>') // Shown as typed: prose, not a mistake.
  })

  it('keeps a block Markdown component inside its list item', () => {
    const steps = component('Steps', 'first\n\nsecond', 'markdown')
    const spy: MarkdownRenderer = { render: (markdown) => markdown }
    const result = new ComponentExpander(new ComponentSet([steps]), spy).expand(
      '- item\n\n  <Steps />\n'
    )
    expect(result.html).toBe('- item\n\n  first\n\n  second\n')
  })
})

describe('layerComponentSources', () => {
  it('lets the environment replace global files by name', () => {
    const global = [
      { name: 'Note', language: 'html' as const, text: 'global note' },
      { name: 'Header', language: 'markdown' as const, text: 'global' }
    ]
    const environment = [{ name: 'Header', language: 'html' as const, text: 'lecture' }]
    expect(layerComponentSources(global, environment)).toEqual([
      { name: 'Header', language: 'html', text: 'lecture' },
      { name: 'Note', language: 'html', text: 'global note' }
    ])
  })
})
