import { autocompletion } from '@codemirror/autocomplete'
import { defaultKeymap, history } from '@codemirror/commands'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { languages } from '@codemirror/language-data'
import { highlightSelectionMatches, search } from '@codemirror/search'
import { EditorState, type Extension } from '@codemirror/state'
import { dropCursor, EditorView, keymap, rectangularSelection } from '@codemirror/view'
import { frontMatterSyntax } from './frontMatter'
import { highlighting } from './highlighting'
import { editorTheme } from './theme'

/**
 * The editor's fixed set of CodeMirror extensions. Options that change at runtime
 * live in EditorOptions; keybindings come from KeybindingService.
 */
export function baseExtensions(): Extension[] {
  return [
    history(),
    // drawSelection() lives in EditorOptions (its blink rate is a setting).
    dropCursor(),

    // Multiple cursors, with VS Code's mouse gestures:
    // Option-click adds a cursor, Shift-Option-drag selects a column.
    EditorState.allowMultipleSelections.of(true),
    EditorView.clickAddsSelectionRange.of((event) => event.altKey && !event.shiftKey),
    rectangularSelection({ eventFilter: (event) => event.altKey && event.shiftKey }),

    // GitHub-flavoured Markdown (tables, task lists, strikethrough), with raw HTML
    // highlighted and fenced code highlighted in its own language (each language
    // is loaded the first time it appears). Also gives list continuation on Enter
    // and "paste a URL over a selection = link".
    // The front matter at the top is read as YAML (frontMatter.ts).
    markdown({
      base: markdownLanguage,
      codeLanguages: languages,
      extensions: frontMatterSyntax
    }),
    highlighting(),

    // Completion menus (component names and parameters: ComponentAssist). Here,
    // before the KeybindingService's keymap, so that while a menu is open its keys
    // (Enter, arrows, Escape) win; closed, they fall through to our bindings.
    autocompletion({ icons: false }),

    search({ top: true }),
    highlightSelectionMatches(),

    // Standard editing and movement keys (arrows, word/line moves, deletion...).
    // Lower precedence than the KeybindingService, which overrides where needed.
    keymap.of(defaultKeymap),

    editorTheme,
    // Native spelling (macOS system checker; Windows spellchecker elsewhere).
    EditorView.contentAttributes.of({ spellcheck: 'true', autocorrect: 'off' })
  ]
}
