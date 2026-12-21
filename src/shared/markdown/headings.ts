import { splitFrontMatter } from './frontMatter'
import { HeadingSlugger } from './headingSlug'
import { markdownParser } from './parser'

/*
 * A document's headings, as text a reader sees, and their anchors. The editor
 * reads them from its own syntax tree (editor/outline.ts); main reads another
 * file's with `markdownHeadings`, for link suggestions. Both give the same text,
 * so both give the same anchors as the preview (headingSlug.ts).
 */

export interface MarkdownHeading {
  /** 1 to 6. */
  readonly level: number
  /** The heading's text without its marks ("#", "===") or inline markup. */
  readonly text: string
}

export interface AnchoredHeading extends MarkdownHeading {
  /** Its anchor, as the preview makes it ("getting-started"). */
  readonly anchor: string
}

/** ATXHeading2, SetextHeading1...: the syntax tree's heading nodes, in both parsers. */
export const HEADING_NODE = /^(ATX|Setext)Heading([1-6])$/

/**
 * A heading's text from its node's name and its first line of source:
 * "## Title ##" -> "Title".
 */
export function headingText(nodeName: string, source: string): string {
  return nodeName.startsWith('ATX')
    ? plainText(source.replace(/^#{1,6}/, '').replace(/(^|\s)#+\s*$/, ''))
    : plainText(source)
}

/**
 * The text a reader sees: links and images reduced to their text, emphasis and
 * code marks dropped, HTML tags removed. Good enough for a list of headings;
 * not a Markdown renderer.
 */
export function plainText(source: string): string {
  return source
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/!?\[([^\]]*)\]\[[^\]]*\]/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/(\*\*|__|~~|\*|_|`)(?=\S)([^]*?\S)\1/g, '$2')
    .replace(/\\([\\`*_{}[\]()#+\-.!~|<>])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Every heading of a Markdown text, in order, with the editor's parser. Front
 * matter is skipped (plain Markdown would read its last key as a setext
 * heading), and so are empty headings ("#" alone).
 */
export function markdownHeadings(text: string): MarkdownHeading[] {
  const { body } = splitFrontMatter(text)
  const headings: MarkdownHeading[] = []
  markdownParser.parse(body).iterate({
    enter: (node) => {
      const match = HEADING_NODE.exec(node.name)
      if (!match) return true
      const lineEnd = body.indexOf('\n', node.from)
      const source = body.slice(node.from, Math.min(node.to, lineEnd < 0 ? node.to : lineEnd))
      const heading = headingText(node.name, source)
      if (heading) headings.push({ level: Number(match[2]), text: heading })
      return false
    }
  })
  return headings
}

/** Headings with their anchors: a repeated one gets a number, as in the preview. */
export function withAnchors(headings: readonly MarkdownHeading[]): AnchoredHeading[] {
  const slugger = new HeadingSlugger()
  return headings.map(({ level, text }) => ({ level, text, anchor: slugger.slug(text) }))
}
