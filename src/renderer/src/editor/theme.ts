import { EditorView } from '@codemirror/view'

/**
 * Overrides of CodeMirror's built-in look. These have to be a CodeMirror theme (not
 * plain CSS) to outrank its base styles. Every value is a CSS variable, so users
 * restyle the editor by setting variables in editor.css, not by fighting selectors.
 */
export const editorTheme = EditorView.theme({
  '&': {
    height: '100%',
    backgroundColor: 'var(--background)',
    color: 'var(--foreground)'
  },
  '&.cm-focused': { outline: 'none' },

  '.cm-scroller': {
    fontFamily: 'var(--editor-font-family)',
    fontSize: 'var(--editor-font-size)',
    lineHeight: 'var(--editor-line-height)',
    // Centres a column of at most --editor-max-width (gutter included); the
    // percentage is of the editor's width.
    paddingInline: 'max(0px, calc((100% - var(--editor-max-width)) / 2))'
  },
  '.cm-content': {
    padding: '0 0 var(--editor-padding)',
    caretColor: 'var(--caret)'
  },
  '.cm-line': {
    padding: '0 var(--editor-padding) 0 calc(var(--editor-padding) - var(--fold-gutter-width))'
  },
  '.cm-cursor, .cm-dropCursor': { borderLeftColor: 'var(--caret)', borderLeftWidth: '2px' },
  // CodeMirror blinks in steps; easing the same keyframes makes the cursor fade.
  // Same selector as CodeMirror's own rule, so this one wins.
  '&.cm-smoothCaret.cm-focused > .cm-scroller > .cm-cursorLayer': {
    animationTimingFunction: 'ease-in-out'
  },

  // Current line (editor/currentLine.ts): only while the editor has focus, so a
  // window left in the background, or reading in a pinned window, shows no bar.
  '&.cm-focused .cm-currentLine, &.cm-focused .cm-currentLineGutter': {
    backgroundColor: 'var(--active-line)'
  },
  '.cm-selectionBackground, &.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground':
    { backgroundColor: 'var(--selection)' },

  // Fold gutter: no background, no border; chevrons styled in editor-folding.css.
  '.cm-gutters': {
    backgroundColor: 'transparent',
    border: 'none',
    color: 'var(--muted)'
  },
  '.cm-foldGutter .cm-gutterElement': {
    width: 'var(--fold-gutter-width)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer'
  },
  '.cm-foldPlaceholder': {
    backgroundColor: 'var(--hover)',
    border: 'none',
    color: 'var(--muted)',
    padding: '0 6px',
    margin: '0 4px',
    borderRadius: '4px'
  },

  // Find / replace bar.
  '.cm-panels': {
    backgroundColor: 'var(--background)',
    color: 'var(--foreground)'
  },
  '.cm-panels.cm-panels-top': { borderBottom: '1px solid var(--border)' },
  '.cm-search': {
    fontFamily: 'var(--ui-font)',
    fontSize: '12px',
    padding: '6px var(--editor-padding)',
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: '4px 6px'
  },
  '.cm-search br': { flexBasis: '100%', height: 0 },
  '.cm-textfield': {
    font: 'inherit',
    color: 'inherit',
    backgroundColor: 'var(--hover)',
    border: '1px solid transparent',
    borderRadius: '5px',
    padding: '3px 6px',
    margin: 0
  },
  '.cm-textfield:focus': { outline: 'none', borderColor: 'var(--caret)' },
  '.cm-button': {
    font: 'inherit',
    color: 'inherit',
    backgroundImage: 'none',
    backgroundColor: 'transparent',
    border: '1px solid var(--border)',
    borderRadius: '5px',
    padding: '2px 8px',
    margin: 0
  },
  '.cm-button:hover': { backgroundColor: 'var(--hover)' },
  '.cm-search label': { display: 'inline-flex', alignItems: 'center', gap: '3px' },
  '.cm-search [name=close]': {
    fontSize: '16px',
    color: 'var(--muted)',
    right: 'calc(var(--editor-padding) - 8px)'
  },

  // Tooltips: completion (components, settings), diagnostics and hovers.
  '.cm-tooltip': {
    fontFamily: 'var(--ui-font)',
    fontSize: '12px',
    backgroundColor: 'var(--popover)',
    color: 'var(--foreground)',
    border: 'none',
    borderRadius: '8px',
    boxShadow: 'var(--shadow)',
    overflow: 'hidden'
  },
  '.cm-tooltip.cm-tooltip-autocomplete > ul': { fontFamily: 'var(--ui-font)', padding: '4px' },
  '.cm-tooltip.cm-tooltip-autocomplete > ul > li': { padding: '2px 8px', borderRadius: '5px' },
  '.cm-tooltip-autocomplete ul li[aria-selected]': {
    backgroundColor: 'var(--accent-soft)',
    color: 'var(--foreground)'
  },
  '.cm-completionDetail': { color: 'var(--muted)', fontStyle: 'normal', marginLeft: '8px' },
  '.cm-completionMatchedText': { textDecoration: 'none', fontWeight: '600' },
  '.cm-tooltip.cm-completionInfo': {
    padding: '6px 10px',
    whiteSpace: 'pre-line',
    maxWidth: '320px'
  },
  '.cm-tooltip-lint': { padding: '2px' },
  '.cm-diagnostic': { padding: '4px 8px', borderLeftWidth: '3px' },
  '.cm-diagnosticAction': {
    font: 'inherit',
    backgroundColor: 'var(--accent)',
    color: 'var(--background)',
    borderRadius: '5px',
    padding: '1px 8px',
    marginLeft: '8px'
  },
  '.cm-component-hover': { padding: '6px 10px', maxWidth: '360px' },
  '.cm-component-hover code': { fontFamily: 'var(--editor-font-family)' },
  '.cm-component-hover__title': { fontWeight: '600' },
  '.cm-component-hover__detail': { color: 'var(--muted)', fontWeight: 'normal' },
  '.cm-component-hover__text': { marginTop: '4px' },
  '.cm-component-hover__params': { margin: '4px 0 0', paddingLeft: '16px' },
  '.cm-setting-hover': { padding: '6px 10px', maxWidth: '400px' },
  '.cm-setting-hover__title': { fontWeight: '600', fontFamily: 'var(--editor-font-family)' },
  '.cm-setting-hover__text': { marginTop: '4px' },
  '.cm-setting-hover__detail': { marginTop: '4px', color: 'var(--muted)' },

  '.cm-searchMatch': { backgroundColor: 'var(--match)', borderRadius: '2px' },
  '.cm-searchMatch-selected': { backgroundColor: 'var(--match-selected)' },
  '.cm-selectionMatch': { backgroundColor: 'var(--match)' }
})
