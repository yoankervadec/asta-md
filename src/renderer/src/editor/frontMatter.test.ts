import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { codeFolding, ensureSyntaxTree, foldable, foldedRanges } from '@codemirror/language'
import { EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { foldFrontMatter, frontMatterSyntax } from './frontMatter'

/** The editor's language setup, without the parts that need a DOM. */
function stateOf(doc: string): EditorState {
  const state = EditorState.create({
    doc,
    extensions: [markdown({ base: markdownLanguage, extensions: frontMatterSyntax }), codeFolding()]
  })
  ensureSyntaxTree(state, state.doc.length, 5000)
  return state
}

function nodeNames(state: EditorState): string[] {
  const names: string[] = []
  ensureSyntaxTree(state, state.doc.length, 5000)!.iterate({
    enter: (n) => void names.push(n.name)
  })
  return names
}

function foldFirstLine(state: EditorState): { from: number; to: number } | null {
  return foldable(state, 0, state.doc.line(1).to)
}

const DOC = '---\ntitle: Week 3\nenv: lecture\n---\n\n# Intro\n\nText\n\n# Next\n'

describe('front matter syntax', () => {
  it('reads the block as front matter with YAML inside, not as a heading', () => {
    const names = nodeNames(stateOf(DOC))
    expect(names).toContain('FrontMatter')
    expect(names).toContain('Pair') // from the YAML parser
    expect(names).not.toContain('SetextHeading2')
    expect(names).toContain('ATXHeading1')
  })

  it('accepts "..." as the closing fence and an empty block', () => {
    expect(nodeNames(stateOf('---\nenv: a\n...\n# Hi\n'))).toContain('ATXHeading1')
    expect(nodeNames(stateOf('---\n---\n# Hi\n'))).toContain('FrontMatter')
  })

  it('leaves a document that starts with a rule alone', () => {
    for (const doc of ['---\n# Intro\n\nText\n', '---\n\nText\n---\n', '---\nSome text\n---\n']) {
      const names = nodeNames(stateOf(doc))
      expect(names).not.toContain('FrontMatter')
      expect(names).toContain('HorizontalRule')
    }
  })

  it('only starts on the first line', () => {
    expect(nodeNames(stateOf('Text\n\n---\nenv: a\n---\n'))).not.toContain('FrontMatter')
  })

  it('keeps Markdown active in the body', () => {
    const state = stateOf(DOC)
    expect(markdownLanguage.isActiveAt(state, state.doc.line(8).from)).toBe(true)
    expect(markdownLanguage.isActiveAt(state, state.doc.line(2).from + 1)).toBe(false)
  })
})

describe('front matter folding', () => {
  it('folds the block from its first line to the closing fence', () => {
    const state = stateOf(DOC)
    expect(foldFirstLine(state)).toEqual({ from: 3, to: 34 })
    expect(state.doc.sliceString(3, 34)).toBe('\ntitle: Week 3\nenv: lecture\n---')
  })

  it('still folds headings in the body', () => {
    const state = stateOf(DOC)
    const heading = state.doc.line(6)
    expect(foldable(state, heading.from, heading.to)).not.toBeNull()
  })

  it('does not fold an unclosed block', () => {
    expect(foldFirstLine(stateOf('---\nenv: a\n\n# Intro\n'))).toBeNull()
  })

  it('folds at startup and puts the cursor at the start of the body', () => {
    let state = stateOf(DOC)
    state = state.update(foldFrontMatter(state)!).state
    const folded: { from: number; to: number }[] = []
    foldedRanges(state).between(0, state.doc.length, (from, to) => void folded.push({ from, to }))
    expect(folded).toEqual([{ from: 3, to: 34 }])
    expect(state.selection.main.head).toBe(35)
  })

  it('folds a document that is only front matter', () => {
    const state = stateOf('---\nenv: a\n---')
    const folded = state.update(foldFrontMatter(state)!).state
    expect(foldedRanges(folded).size).toBe(1)
    expect(folded.selection.main.head).toBe(state.doc.length)
  })

  it('does nothing without front matter', () => {
    expect(foldFrontMatter(stateOf('# Intro\n\n---\n\nText\n'))).toBeUndefined()
    expect(foldFrontMatter(stateOf('---\nenv: a\n\n# Intro\n'))).toBeUndefined()
  })
})
