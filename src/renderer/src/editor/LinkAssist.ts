import type {
  Completion,
  CompletionContext,
  CompletionResult,
  CompletionSource
} from '@codemirror/autocomplete'
import { EditorState, type Extension } from '@codemirror/state'
import type { AstaBridge } from '@shared/ipc/bridge'
import type { LinkableFile } from '@shared/ipc/contract'
import {
  decodeLinkPath,
  encodeLinkPath,
  typedDestination,
  type TypedDestination
} from '@shared/links/linkDestination'
import { withAnchors, type AnchoredHeading } from '@shared/markdown/headings'
import { isVerbatimAt } from './markdownSyntax'
import { documentHeadings } from './outline'

/** How long a list of files is reused: one link's typing, not one session. */
const FILES_TTL_MS = 5000
/** A path that is a URL ("https:", "mailto:"): nothing to suggest. */
const SCHEME = /^[a-z][a-z\d+.-]*:/i
/** What a typed path or anchor can grow by and keep the same suggestions. */
const DESTINATION_CHARS = /^[^\s()<>#]*$/

/**
 * Suggestions while typing a link's destination (see linkDestination.ts):
 * - after `](`, or in a reference definition: files from the document's
 *   folder and below, by relative path, encoded as `saveImage` writes them;
 *   after `![`, images only;
 * - after `#`: headings, by the anchors the preview gives them: the document's
 *   own for `](#`, another Markdown file's for `](file.md#`.
 * Main lists the files and reads other files' headings.
 */
export class LinkAssist {
  private files: { readonly list: Promise<LinkableFile[]>; readonly at: number } | undefined

  constructor(private readonly bridge: AstaBridge) {}

  /** For Markdown documents. Completion itself is turned on in baseExtensions. */
  extension(): Extension {
    return EditorState.languageData.of(() => [{ autocomplete: this.complete }])
  }

  private readonly complete: CompletionSource = (context) => {
    if (isVerbatimAt(context.state, context.pos)) return null
    const line = context.state.doc.lineAt(context.pos)
    const typed = typedDestination(context.state.sliceDoc(line.from, context.pos))
    if (!typed || SCHEME.test(typed.path)) return null
    const from = line.from + typed.from
    return typed.fragment
      ? this.completeHeading(context, typed, line.from + typed.fragment.from)
      : this.completeFile(context, typed, from)
  }

  private async completeFile(
    context: CompletionContext,
    typed: TypedDestination,
    from: number
  ): Promise<CompletionResult | null> {
    const files = await this.listFiles()
    if (context.aborted) return null
    const options = files
      .filter((file) => !typed.image || file.kind === 'image')
      .map((file, index) => fileCompletion(file, index, typed.image))
    return options.length > 0 ? { from, options, validFor: DESTINATION_CHARS } : null
  }

  private async completeHeading(
    context: CompletionContext,
    typed: TypedDestination,
    from: number
  ): Promise<CompletionResult | null> {
    const headings = typed.path
      ? await this.bridge.invoke('links:headings', decodeLinkPath(typed.path))
      : withAnchors(documentHeadings(context.state))
    if (context.aborted || !headings) return null
    const options = headings.filter((heading) => heading.anchor).map(headingCompletion)
    return options.length > 0 ? { from, options, validFor: DESTINATION_CHARS } : null
  }

  private listFiles(): Promise<LinkableFile[]> {
    const now = Date.now()
    if (!this.files || now - this.files.at > FILES_TTL_MS) {
      this.files = { list: this.bridge.invoke('links:listFiles'), at: now }
    }
    return this.files.list
  }
}

/** Nearest files first; after "](", Markdown files before the rest. */
function fileCompletion(file: LinkableFile, index: number, image: boolean): Completion {
  return {
    label: encodeLinkPath(file.path),
    displayLabel: file.path,
    type: file.kind === 'markdown' ? 'text' : 'variable',
    boost: !image && file.kind === 'markdown' ? 1 : 0,
    sortText: order(index)
  }
}

/** In document order, indented by level, the anchor shown beside. */
function headingCompletion(heading: AnchoredHeading, index: number): Completion {
  return {
    label: heading.anchor,
    displayLabel: `${'\u2003'.repeat(heading.level - 1)}${heading.text}`,
    detail: `#${heading.anchor}`,
    type: 'text',
    sortText: order(index)
  }
}

/** A sort key that keeps the original order among equally good matches. */
function order(index: number): string {
  return String(index).padStart(6, '0')
}
