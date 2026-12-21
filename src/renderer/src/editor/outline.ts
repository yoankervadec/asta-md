import { ensureSyntaxTree, syntaxTree } from '@codemirror/language'
import type { EditorState } from '@codemirror/state'
import { HeadingSlugger, slugify } from '@shared/markdown/headingSlug'
import { HEADING_NODE, headingText, type MarkdownHeading } from '@shared/markdown/headings'

/*
 * The document's outline: its headings, read from the editor's syntax tree, so
 * a "#" in a code block or front matter is not a heading.
 */

export interface OutlineHeading extends MarkdownHeading {
  /** Where the heading starts (its first line, after any quote or list marks). */
  readonly from: number
  /** Where it ends. */
  readonly to: number
}

/** How long the parser may work to reach the end of the document. */
const PARSE_TIMEOUT_MS = 200

/** Every heading, in document order. Empty headings ("#" alone) are left out. */
export function documentHeadings(state: EditorState): OutlineHeading[] {
  const tree = ensureSyntaxTree(state, state.doc.length, PARSE_TIMEOUT_MS) ?? syntaxTree(state)
  const headings: OutlineHeading[] = []
  tree.iterate({
    enter: (node) => {
      const match = HEADING_NODE.exec(node.name)
      if (!match) return
      const firstLine = state.doc.lineAt(node.from)
      const source = state.sliceDoc(node.from, Math.min(node.to, firstLine.to))
      const text = headingText(node.name, source)
      if (text) headings.push({ level: Number(match[2]), text, from: node.from, to: node.to })
      return false
    }
  })
  return headings
}

/**
 * The heading a link anchor (`#getting-started`) names, with the preview's
 * anchors (headingSlug.ts). An anchor written by hand ("#Getting Started") is
 * matched too, through its own slug.
 */
export function headingForAnchor(state: EditorState, anchor: string): OutlineHeading | undefined {
  const headings = documentHeadings(state)
  const slugger = new HeadingSlugger()
  const slugs = headings.map((heading) => slugger.slug(heading.text))
  const index = slugs.indexOf(anchor)
  return headings[index >= 0 ? index : slugs.indexOf(slugify(anchor))]
}

/** The heading whose section holds `pos`: the last one starting at or before it. */
export function headingAt(headings: readonly OutlineHeading[], pos: number): number {
  let found = -1
  for (let i = 0; i < headings.length && headings[i].from <= pos; i++) found = i
  return found
}

/**
 * The headings whose sections hold `pos`, outermost first: the section's own
 * heading and each heading above it of a lower level ("Intro > Setup").
 */
export function sectionTrail(headings: readonly OutlineHeading[], pos: number): OutlineHeading[] {
  const index = headingAt(headings, pos)
  if (index < 0) return []
  const trail = [headings[index]]
  for (let i = index - 1; i >= 0 && trail[0].level > 1; i--) {
    if (headings[i].level < trail[0].level) trail.unshift(headings[i])
  }
  return trail
}
