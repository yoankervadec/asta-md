import { describe, expect, it } from 'vitest'
import { MarkdownItRenderer } from './MarkdownItRenderer'

const render = (markdown: string): string => new MarkdownItRenderer().render(markdown).trim()

describe('taskLists', () => {
  it('turns boxes into checkboxes, with GitHub classes', () => {
    expect(render('- [ ] to do\n- [x] **done**\n- plain')).toBe(
      [
        '<ul class="contains-task-list">',
        '<li class="task-list-item"><input type="checkbox" class="task-list-item-checkbox"> to do</li>',
        '<li class="task-list-item"><input type="checkbox" class="task-list-item-checkbox" checked> <strong>done</strong></li>',
        '<li>plain</li>',
        '</ul>'
      ].join('\n')
    )
  })

  it('works in ordered, nested and loose lists, and with an empty item', () => {
    expect(render('1. [X] one')).toContain('<ol class="contains-task-list">')
    expect(render('- a\n  - [ ] b')).toBe(
      [
        '<ul>',
        '<li>a',
        '<ul class="contains-task-list">',
        '<li class="task-list-item"><input type="checkbox" class="task-list-item-checkbox"> b</li>',
        '</ul>',
        '</li>',
        '</ul>'
      ].join('\n')
    )
    expect(render('- [ ] a\n\n- [x] b')).toContain(
      '<p><input type="checkbox" class="task-list-item-checkbox"> a</p>'
    )
    expect(render('- [x]')).toContain('checked></li>')
  })

  it('leaves other brackets alone', () => {
    expect(render('- [ ]x')).toBe('<ul>\n<li>[ ]x</li>\n</ul>')
    expect(render('- [y] no')).toBe('<ul>\n<li>[y] no</li>\n</ul>')
    expect(render('[ ] not in a list')).toBe('<p>[ ] not in a list</p>')
    expect(render('- text [ ] later')).toBe('<ul>\n<li>text [ ] later</li>\n</ul>')
  })
})
