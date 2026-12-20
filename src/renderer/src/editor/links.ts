import { syntaxTree } from '@codemirror/language'
import { StateEffect, StateField, type EditorState, type Extension } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, type DecorationSet } from '@codemirror/view'
import type { SyntaxNode } from '@lezer/common'
import type { OperatingSystem } from '@shared/keybindings/KeySequence'

/*
 * Links in the editor: finding the one at a position (from the syntax tree),
 * and following it with Cmd+click (Ctrl+click on Windows). While the key is
 * held, the link under the mouse is underlined, as in VS Code. Alt+click stays
 * "add a cursor".
 */

export interface LinkAt {
  /** The destination as written ("chapter.md#part", "https://..."). */
  readonly href: string
  /** The whole link (text and destination), for the hover underline. */
  readonly from: number
  readonly to: number
}

/** Nodes that are a link as a whole. */
const LINK_NODES = new Set(['Link', 'Image', 'Autolink', 'LinkReference'])

/**
 * The link at `pos`: an inline link or image, a reference link (followed to its
 * definition), an <autolink>, a bare URL, or a link definition.
 */
export function linkAt(state: EditorState, pos: number): LinkAt | undefined {
  const tree = syntaxTree(state)
  for (const side of [1, -1] as const) {
    for (let node: SyntaxNode | null = tree.resolveInner(pos, side); node; node = node.parent) {
      if (node.name === 'URL' && !LINK_NODES.has(node.parent?.name ?? '')) {
        return { href: state.sliceDoc(node.from, node.to), from: node.from, to: node.to }
      }
      if (!LINK_NODES.has(node.name)) continue
      const href = destination(state, node)
      return href ? { href, from: node.from, to: node.to } : undefined
    }
  }
  return undefined
}

/** A link node's destination: its URL, or its reference's definition. */
function destination(state: EditorState, link: SyntaxNode): string | undefined {
  const url = link.getChild('URL')
  if (url) return state.sliceDoc(url.from, url.to)
  // [text][label], or [text] alone (the text is the label).
  const label = link.getChild('LinkLabel')
  const name = label
    ? state.sliceDoc(label.from + 1, label.to - 1)
    : state.sliceDoc(link.from, link.to).replace(/^!?\[|\]$/g, '')
  return definitionOf(state, name)
}

/** Labels match without case, and with runs of spaces as one. */
function normalizeLabel(label: string): string {
  return label.trim().replace(/\s+/g, ' ').toLowerCase()
}

function definitionOf(state: EditorState, label: string): string | undefined {
  const wanted = normalizeLabel(label)
  let found: string | undefined
  syntaxTree(state).iterate({
    enter: (node) => {
      if (found) return false
      if (node.name !== 'LinkReference') return undefined
      const name = node.node.getChild('LinkLabel')
      const url = node.node.getChild('URL')
      if (name && url && normalizeLabel(state.sliceDoc(name.from + 1, name.to - 1)) === wanted) {
        found = state.sliceDoc(url.from, url.to)
      }
      return false
    }
  })
  return found
}

const setHover = StateEffect.define<{ from: number; to: number } | null>()

const hoverMark = Decoration.mark({ class: 'cm-link-hover' })

/** The link underlined while the modifier is held over it. */
const hoverField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(decorations, transaction) {
    decorations = decorations.map(transaction.changes)
    for (const effect of transaction.effects) {
      if (!effect.is(setHover)) continue
      decorations = effect.value
        ? Decoration.set(hoverMark.range(effect.value.from, effect.value.to))
        : Decoration.none
    }
    return decorations
  },
  provide: (field) => EditorView.decorations.from(field)
})

/**
 * Follows links with Cmd+click (Ctrl+click on Windows), calling `open` with
 * the link's destination.
 */
export function followLinks(os: OperatingSystem, open: (href: string) => void): Extension {
  const modifier = (event: MouseEvent | KeyboardEvent): boolean =>
    (os === 'mac' ? event.metaKey : event.ctrlKey) && !event.altKey && !event.shiftKey

  const hoverPlugin = ViewPlugin.fromClass(
    class {
      private mouse: { x: number; y: number } | undefined
      private hovered: LinkAt | undefined

      constructor(private readonly view: EditorView) {}

      track(event: MouseEvent): void {
        this.mouse = { x: event.clientX, y: event.clientY }
        this.refresh(modifier(event))
      }

      key(event: KeyboardEvent): void {
        this.refresh(modifier(event))
      }

      leave(): void {
        this.mouse = undefined
        this.refresh(false)
      }

      private refresh(held: boolean): void {
        const pos = held && this.mouse ? this.view.posAtCoords(this.mouse) : null
        const link = pos === null ? undefined : linkAt(this.view.state, pos)
        if (link?.from === this.hovered?.from && link?.to === this.hovered?.to) return
        this.hovered = link
        this.view.dispatch({ effects: setHover.of(link ? { from: link.from, to: link.to } : null) })
      }
    },
    {
      eventObservers: {
        mousemove(event) {
          this.track(event)
        },
        mouseleave() {
          this.leave()
        },
        keydown(event) {
          this.key(event)
        },
        keyup(event) {
          this.key(event)
        }
      }
    }
  )

  return [
    hoverField,
    hoverPlugin,
    EditorView.domEventHandlers({
      mousedown(event, view) {
        if (event.button !== 0 || !modifier(event)) return false
        const pos = view.posAtCoords({ x: event.clientX, y: event.clientY })
        const link = pos === null ? undefined : linkAt(view.state, pos)
        if (!link) return false
        event.preventDefault()
        open(link.href)
        return true
      }
    }),
    EditorView.theme({
      '.cm-link-hover, .cm-link-hover *': {
        textDecoration: 'underline',
        cursor: 'pointer'
      }
    })
  ]
}
