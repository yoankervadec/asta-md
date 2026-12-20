import { describe, expect, it } from 'vitest'
import { MarkdownFormatter } from './MarkdownFormatter'

const formatter = new MarkdownFormatter()

/** Lines in, lines out: easier to read than strings full of "\n". */
function format(...lines: string[]): string[] {
  return formatter.format(lines.join('\n')).split('\n')
}

describe('MarkdownFormatter', () => {
  describe('headings', () => {
    it('adds the space after the hashes', () => {
      expect(format('#Title', '', '##Sub')).toEqual(['# Title', '', '## Sub', ''])
    })

    it('collapses extra spaces and trims', () => {
      expect(format('##   Title  ')).toEqual(['## Title', ''])
    })

    it('surrounds headings with exactly one blank line', () => {
      expect(format('text', '# A', 'more', '', '', '## B', '')).toEqual([
        'text',
        '',
        '# A',
        '',
        'more',
        '',
        '## B',
        ''
      ])
    })

    it('handles setext headings as one block', () => {
      expect(format('intro', '', 'Title', '=====', 'text')).toEqual([
        'intro',
        '',
        'Title',
        '=====',
        '',
        'text',
        ''
      ])
    })

    it('leaves "#" inside a paragraph alone', () => {
      expect(format('see issue', '#12 for details')).toEqual(['see issue', '#12 for details', ''])
    })
  })

  describe('blank lines and whitespace', () => {
    it('keeps at most one blank line, none at the start', () => {
      expect(format('', '', 'a', '', '', '', 'b')).toEqual(['a', '', 'b', ''])
    })

    it('removes trailing spaces but keeps a two-space line break', () => {
      expect(format('line one   ', 'line two  ', '', 'end  ')).toEqual([
        'line one  ',
        'line two',
        '',
        'end',
        ''
      ])
    })

    it('ends with exactly one newline', () => {
      expect(formatter.format('a\n\n\n')).toBe('a\n')
      expect(formatter.format('a')).toBe('a\n')
      expect(formatter.format('')).toBe('')
      expect(formatter.format('\n\n')).toBe('')
    })

    it('keeps Windows line endings', () => {
      expect(formatter.format('#A\r\ntext')).toBe('# A\r\n\r\ntext\r\n')
    })
  })

  describe('lists', () => {
    it('turns "*" and "+" bullets into "-"', () => {
      expect(format('* a', '* b', '', '+ c')).toEqual(['- a', '- b', '', '- c', ''])
    })

    it('does not mistake a rule or emphasis for a bullet', () => {
      expect(format('* * *', '', '*emphasis*')).toEqual(['* * *', '', '*emphasis*', ''])
    })

    it('renumbers ordered lists from their first number', () => {
      expect(format('1. a', '1. b', '1. c')).toEqual(['1. a', '2. b', '3. c', ''])
      expect(format('3) a', '7) b')).toEqual(['3) a', '4) b', ''])
    })

    it('uses one space after the marker', () => {
      expect(format('-   a', '', '1.   b')).toEqual(['- a', '', '1. b', ''])
    })

    it('puts nested items at the parent text column', () => {
      expect(format('- a', '    - b', '        - c', '- d')).toEqual([
        '- a',
        '  - b',
        '    - c',
        '- d',
        ''
      ])
      expect(format('1. a', '    - b')).toEqual(['1. a', '   - b', ''])
    })

    it('does not nest what CommonMark does not nest', () => {
      // Two spaces is less than "1. " is wide: a separate list, as the preview shows it.
      expect(format('1. a', '  - b')).toEqual(['1. a', '- b', ''])
    })

    it('moves paragraphs and code inside an item with it', () => {
      expect(
        format('1. a', '    - b', '', '      more b', '', '      ```', '        code', '      ```')
      ).toEqual([
        '1. a',
        '   - b',
        '',
        '     more b',
        '',
        '     ```',
        '       code',
        '     ```',
        ''
      ])
    })

    it('renumbering to a wider number shifts the children', () => {
      const input = Array.from({ length: 10 }, () => '1. x')
      input.push('   - child')
      const output = format(...input)
      expect(output[9]).toBe('10. x')
      expect(output[10]).toBe('    - child')
    })

    it('keeps tabs used to nest items, and only swaps their markers', () => {
      expect(format('* a', '\t* b', '\t\t* c', '\t  more c', '* d')).toEqual([
        '- a',
        '\t- b',
        '\t\t- c',
        '\t  more c',
        '- d',
        ''
      ])
      expect(format('1. a', '1. b', '\t- c')).toEqual(['1. a', '2. b', '\t- c', ''])
    })

    it('keeps a tab after the marker', () => {
      expect(format('-\ta', '-\tb')).toEqual(['-\ta', '-\tb', ''])
    })

    it('only swaps markers inside blockquotes', () => {
      expect(format('> * a', '>     * b')).toEqual(['> - a', '>     - b', ''])
    })
  })

  describe('tables', () => {
    it('aligns columns and keeps alignment markers', () => {
      expect(format('|a|bb|c|', '|:-|:-:|-:|', '|long text|x|1|')).toEqual([
        '| a         | bb  |   c |',
        '| :-------- | :-: | --: |',
        '| long text |  x  |   1 |',
        ''
      ])
    })

    it('adds missing cells and pipes', () => {
      expect(format('a | b', '--|--', '1')).toEqual([
        '| a   | b   |',
        '| --- | --- |',
        '| 1   |     |',
        ''
      ])
    })

    it('keeps escaped pipes in a cell', () => {
      expect(format('| a |', '|---|', '| x \\| y |')).toEqual([
        '| a      |',
        '| ------ |',
        '| x \\| y |',
        ''
      ])
    })

    it('stays inside a list item', () => {
      expect(format('- item', '', '  |a|b|', '  |-|-|')).toEqual([
        '- item',
        '',
        '  | a   | b   |',
        '  | --- | --- |',
        ''
      ])
    })

    it('measures accented and wide characters by display width', () => {
      expect(format('|é|x|', '|-|-|', '|日本|y|')).toEqual([
        '| é    | x   |',
        '| ---- | --- |',
        '| 日本 | y   |',
        ''
      ])
    })
  })

  describe('never touches', () => {
    it('fenced code', () => {
      const code = ['```md', '#Title  ', '* a', '', '', '|a|b|', '|-|-|', '```']
      expect(format(...code)).toEqual([...code, ''])
    })

    it('indented code', () => {
      expect(format('text', '', '    * a  ', '    #x')).toEqual([
        'text',
        '',
        '    * a  ',
        '    #x',
        ''
      ])
    })

    it('display math', () => {
      const math = ['$$', '- a + b  ', '', '', '# x', '$$']
      expect(format(...math)).toEqual([...math, ''])
      expect(format('$$ x  $$')).toEqual(['$$ x  $$', ''])
    })

    it('raw HTML blocks and comments', () => {
      const html = ['<div>', '* a  ', '</div>', '', '<!--', '', '', '#x', '-->']
      expect(format(...html)).toEqual([...html, ''])
    })

    it('front matter', () => {
      const front = ['---', 'title: x  ', 'tags:', '* a', '---']
      expect(format(...front, '#Title')).toEqual([...front, '', '# Title', ''])
    })
  })

  it('is idempotent', () => {
    const messy = [
      '---',
      'env: math',
      '---',
      '#Notes',
      '* one  ',
      '    * nested',
      '+ two',
      '',
      '',
      '1. a',
      '1. b',
      '|x|y|',
      '|-|:-:|',
      '|1|2|'
    ].join('\n')
    const once = formatter.format(messy)
    expect(formatter.format(once)).toBe(once)
  })
})
