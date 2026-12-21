import { describe, expect, it } from 'vitest'
import { ComponentDefinition, type ComponentLanguage } from '../components/ComponentDefinition'
import { ComponentExpander } from '../components/ComponentExpander'
import { ComponentSet } from '../components/ComponentSet'
import { MarkdownItRenderer } from './MarkdownItRenderer'

const markdown = new MarkdownItRenderer()

function component(name: string, text: string, language: ComponentLanguage): ComponentDefinition {
  const parsed = ComponentDefinition.parse(name, language, text)
  expect(parsed.problems).toEqual([])
  return parsed.definition
}

/** What the preview does: components expanded, the rest rendered by markdown-it. */
function preview(document: string, components: ComponentDefinition[] = []): string {
  return new ComponentExpander(new ComponentSet(components), markdown).expand(document).html
}

describe('MarkdownItRenderer', () => {
  it('renders CommonMark', () => {
    expect(markdown.render('# Title\n\nSome *text*.')).toBe(
      '<h1>Title</h1>\n<p>Some <em>text</em>.</p>\n'
    )
  })

  it('lets raw HTML through', () => {
    expect(markdown.render('<div class="note">Hi</div>')).toBe('<div class="note">Hi</div>')
  })

  it('turns bare URLs into links', () => {
    expect(markdown.render('See https://example.com')).toContain(
      '<a href="https://example.com">https://example.com</a>'
    )
  })

  it('keeps quotes and dashes as typed', () => {
    expect(markdown.render('"a" -- b')).toBe('<p>&quot;a&quot; -- b</p>\n')
  })

  it('renders tables', () => {
    expect(markdown.render('| a |\n| - |\n| 1 |')).toContain('<td>1</td>')
  })

  it('keeps images on disk, as file: URLs, but not script URLs', () => {
    expect(markdown.render('![a](file:///tmp/a.png)')).toContain('<img src="file:///tmp/a.png"')
    expect(markdown.render('[x](javascript:alert(1))')).not.toContain('href')
  })
})

describe('footnotes', () => {
  it('links a reference to its note, listed at the end', () => {
    const html = markdown.render('Text[^1] and more.\n\n[^1]: The note.\n\nAfter.')
    expect(html).toContain('<a href="#fn1" id="fnref1">')
    expect(html.indexOf('After.')).toBeLessThan(html.indexOf('The note.'))
  })

  it('gives the notes no line markers: they are out of the order of the text', () => {
    const marked = new MarkdownItRenderer({ sourceMarkers: true })
    const lines = { range: (from: number, to: number) => ({ from, to }) }
    const html = marked.render('Text[^1]\n\n[^1]: The note.\n\nAfter.', lines)
    expect(html).toContain('<!--asta-lines 4-5--><p>After.</p>')
    const notes = html.slice(html.indexOf('<section'))
    expect(notes).not.toContain('asta-lines')
  })
})

describe('math', () => {
  const math = new MarkdownItRenderer({ math: 'html' })

  it('renders inline and display math with KaTeX', () => {
    expect(math.render('Area $\\pi r^2$.')).toContain('class="katex"')
    expect(math.render('$$\nx^2\n$$')).toContain('class="katex-display"')
  })

  it('leaves prices alone', () => {
    expect(math.render('From $5 to $10.')).toBe('<p>From $5 to $10.</p>\n')
  })

  it('shows an error in place of a formula it cannot read', () => {
    expect(math.render('$\\frac{$')).toContain('katex-error')
  })

  it('writes MathML alone when asked', () => {
    const html = new MarkdownItRenderer({ math: 'mathml' }).render('$x$')
    expect(html).toContain('<math')
    expect(html).not.toContain('katex-html')
  })

  it('is off unless asked', () => {
    expect(markdown.render('$x$')).toBe('<p>$x$</p>\n')
  })
})

describe('diagrams', () => {
  it('leaves a Mermaid fence as a placeholder showing its source', () => {
    const html = new MarkdownItRenderer({ diagrams: true }).render('```mermaid\nA-->B\n```')
    expect(html).toBe(
      '<div class="asta-diagram" data-diagram="mermaid"><pre><code>A--&gt;B\n</code></pre></div>\n'
    )
  })

  it('renders it as code otherwise, and other fences as code', () => {
    expect(markdown.render('```mermaid\nA\n```')).toContain('<pre><code class="language-mermaid">')
    const diagrams = new MarkdownItRenderer({ diagrams: true })
    expect(diagrams.render('```js\nA\n```')).toContain('<pre><code class="language-js">')
  })
})

describe('the preview pipeline (ComponentExpander + markdown-it)', () => {
  it('leaves the front matter out', () => {
    expect(preview('---\ntitle: T\n---\n\nBody')).toBe('<p>Body</p>\n')
  })

  it('puts an HTML component back as a block, without a paragraph around it', () => {
    const header = component(
      'Header',
      '---\nparams:\n  title:\n---\n<header>\n\n  <h1>{{ title }}</h1>\n</header>',
      'html'
    )
    const html = preview('<Header title="Heat" />\n\nText', [header])
    expect(html).toBe('<header>\n\n  <h1>Heat</h1>\n</header>\n<p>Text</p>\n')
  })

  it('renders a Markdown component with the document', () => {
    const note = component('Note', '> **Note:** {{ children }}', 'markdown')
    const html = preview('<Note>\nRead *this*.\n</Note>', [note])
    expect(html).toContain('<blockquote>')
    expect(html).toContain('<strong>Note:</strong>')
    expect(html).toContain('<em>this</em>')
  })

  it('renders the children of an HTML component as Markdown', () => {
    const box = component('Box', '<div class="box">{{ children }}</div>', 'html')
    const html = preview('<Box>\n**bold**\n</Box>', [box])
    expect(html).toContain('<div class="box"><p><strong>bold</strong></p>')
  })
})

describe('source line markers (scroll sync)', () => {
  const marked = new MarkdownItRenderer({ sourceMarkers: true })

  /** Each marked block, as "lines tag": `0-1 h1` for a heading on the first line. */
  function blocks(document: string, components: ComponentDefinition[] = []): string[] {
    const html = new ComponentExpander(new ComponentSet(components), marked).expand(document).html
    const found: string[] = []
    const marker = /<!--asta-lines (\d+)-(\d+)-->(?:<!--asta-lines \d+-\d+-->)*\s*<([a-z0-9]+)/g
    for (const match of html.matchAll(marker)) found.push(`${match[1]}-${match[2]} ${match[3]}`)
    return found
  }

  it('marks each block with its lines', () => {
    expect(blocks('# Title\n\nTwo lines\nof text\n\n```\ncode\n```')).toEqual([
      '0-1 h1',
      '2-4 p',
      '5-8 pre'
    ])
  })

  it('marks containers and what they hold', () => {
    // markdown-it counts the blank line after a list in its last item.
    expect(blocks('- one\n- two\n\n> quote')).toEqual([
      '0-3 ul',
      '0-1 li',
      '1-3 li',
      '3-4 blockquote',
      '3-4 p'
    ])
  })

  it('surrounds whole blocks, and adds nothing else', () => {
    const html = marked.render('Text', { range: () => ({ from: 0, to: 1 }) })
    expect(html).toBe('<!--asta-lines 0-1--><p>Text</p>\n<!--/asta-lines-->')
  })

  it('counts lines in the document, front matter included', () => {
    expect(blocks('---\ntitle: T\n---\n\n# Title')).toEqual(['4-5 h1'])
  })

  it('maps raw HTML to its lines', () => {
    expect(blocks('<div>\nhi\n</div>\n\nText')).toEqual(['0-3 div', '4-5 p'])
  })

  it('gives the output of a Markdown component the lines of its call', () => {
    const note = component('Note', '> **Note:**\n>\n> {{ children }}', 'markdown')
    const document = 'Intro\n\n<Note>\nRead *this*.\n</Note>\n\nAfter'
    expect(blocks(document, [note])).toEqual(['0-1 p', '2-5 blockquote', '2-5 p', '2-5 p', '6-7 p'])
  })

  it('gives the output of an HTML component the lines of its call', () => {
    const header = component(
      'Header',
      '---\nparams:\n  title:\n---\n<header><h1>{{ title }}</h1></header>',
      'html'
    )
    const document = '<Header\n  title="Heat"\n/>\n\nText'
    expect(blocks(document, [header])).toEqual(['0-3 header', '4-5 p'])
  })

  it('maps the children of an HTML component to their own lines', () => {
    const box = component('Box', '<div class="box">{{ children }}</div>', 'html')
    const document = '<Box>\n**bold**\n\nmore\n</Box>\n\nEnd'
    expect(blocks(document, [box])).toEqual(['0-5 div', '1-2 p', '3-4 p', '6-7 p'])
  })

  it('adds no markers unless asked', () => {
    expect(preview('# Title')).toBe('<h1>Title</h1>\n')
  })
})

describe('heading ids', () => {
  const renderer = new MarkdownItRenderer({ headingIds: true })

  it('gives headings GitHub-style ids, numbered when repeated', () => {
    expect(renderer.render('# Getting **Started**!\n\n## Notes\n\n## Notes')).toBe(
      '<h1 id="getting-started">Getting <strong>Started</strong>!</h1>\n' +
        '<h2 id="notes">Notes</h2>\n<h2 id="notes-1">Notes</h2>\n'
    )
  })

  it('counts code in the heading text', () => {
    expect(renderer.render('# Run `npm test`')).toBe(
      '<h1 id="run-npm-test">Run <code>npm test</code></h1>\n'
    )
  })

  it('is off by default', () => {
    expect(new MarkdownItRenderer().render('# Title')).toBe('<h1>Title</h1>\n')
  })
})

describe('MarkdownItRenderer code blocks', () => {
  it('uses the highlighter for fenced code, keeping the language class', () => {
    const renderer = new MarkdownItRenderer({
      highlight: (code, language) => (language === 'js' ? `<b>${code.trim()}</b>` : undefined)
    })
    expect(renderer.render('```js title\nx\n```')).toBe(
      '<pre><code class="language-js"><b>x</b></code></pre>\n'
    )
    expect(renderer.render('```py\na<b\n```')).toBe(
      '<pre><code class="language-py">a&lt;b\n</code></pre>\n'
    )
  })
})
