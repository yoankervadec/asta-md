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
