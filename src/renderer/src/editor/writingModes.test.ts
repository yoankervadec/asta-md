import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { ensureSyntaxTree } from '@codemirror/language'
import { EditorSelection, EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { currentBlock } from './writingModes'

/** The text of the block around `|`. */
function block(marked: string): string {
  const pos = marked.indexOf('|')
  const state = EditorState.create({
    doc: marked.replace('|', ''),
    selection: EditorSelection.cursor(pos),
    extensions: markdown({ base: markdownLanguage })
  })
  ensureSyntaxTree(state, state.doc.length)
  const { from, to } = currentBlock(state)
  return state.sliceDoc(from, to)
}

describe('currentBlock', () => {
  it('is the paragraph around the cursor, all its lines', () => {
    expect(block('one\n\ntwo |a\ntwo b\n\nthree')).toBe('two a\ntwo b')
  })

  it('is a whole code block, blank lines included', () => {
    expect(block('text\n\n```\na\n\nb|\n```\n\nmore')).toBe('```\na\n\nb\n```')
  })

  it('is the heading, or one list item', () => {
    expect(block('# Ti|tle\n\ntext')).toBe('# Title')
    expect(block('- one\n- tw|o\n- three')).toBe('- two')
  })

  it('is the cursor line itself on a blank line', () => {
    expect(block('a\n\n|\n\nb')).toBe('')
  })
})
