import { codeFolding, foldGutter } from '@codemirror/language'
import type { Extension } from '@codemirror/state'

/*
 * Folding. What can fold comes from the Markdown language: a heading folds its
 * whole section (up to the next heading of the same or higher level), and multi-line
 * blocks (code, quotes, lists) fold too.
 */

const CHEVRON =
  '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">' +
  '<path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.5" ' +
  'stroke-linecap="round" stroke-linejoin="round"/></svg>'

function marker(open: boolean): HTMLElement {
  const element = document.createElement('span')
  element.className = `cm-fold-marker ${open ? 'cm-fold-marker--open' : 'cm-fold-marker--folded'}`
  element.title = open ? 'Fold' : 'Unfold'
  element.innerHTML = CHEVRON
  return element
}

/**
 * @param showChevrons false keeps folding (commands, shortcuts) but hides the gutter.
 */
export function folding(showChevrons: boolean): Extension {
  return [
    codeFolding({ placeholderText: '…' }),
    showChevrons ? foldGutter({ markerDOM: marker }) : []
  ]
}
