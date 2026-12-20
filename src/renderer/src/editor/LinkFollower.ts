import type { Extension } from '@codemirror/state'
import type { AstaBridge } from '@shared/ipc/bridge'
import type { OperatingSystem } from '@shared/keybindings/KeySequence'
import { parseLinkTarget } from '@shared/links/LinkTarget'
import type { EditorController } from './EditorController'
import { followLinks, linkAt } from './links'
import { headingForAnchor } from './outline'
import { revealPosition } from './reveal'

/**
 * Follows the document's links from the editor: Cmd+click on one (links.ts),
 * or "Open Link" with the cursor in one. A link to one of the document's own
 * headings moves the cursor there; main follows the others (LinkOpener: the
 * browser, or a file, maybe at one of its headings, which comes back here as
 * revealHeading).
 */
export class LinkFollower {
  private editor: EditorController | undefined

  constructor(
    private readonly bridge: AstaBridge,
    private readonly os: OperatingSystem
  ) {}

  /** To pass to the EditorController. */
  extension(): Extension {
    return followLinks(this.os, (href) => this.follow(href))
  }

  attach(editor: EditorController): void {
    this.editor = editor
  }

  /** The link the cursor is in; false when there is none. */
  openAtCursor(): boolean {
    const editor = this.editor
    if (!editor) return false
    const link = linkAt(editor.state, editor.state.selection.main.head)
    if (!link) return false
    this.follow(link.href)
    return true
  }

  follow(href: string): void {
    const target = parseLinkTarget(href)
    if (!target) return
    if (target.kind === 'heading') this.revealHeading(target.fragment)
    else void this.bridge.invoke('link:open', href)
  }

  /** Moves the cursor to the heading an anchor names, near the top of the window. */
  revealHeading(anchor: string): void {
    const editor = this.editor
    const heading = editor && headingForAnchor(editor.state, anchor)
    if (editor && heading) revealPosition(editor, heading.from, 'top')
  }
}
