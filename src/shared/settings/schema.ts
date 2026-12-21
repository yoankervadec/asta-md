import { z } from 'zod'
import { FONT_SIZE } from './fontSize'

/**
 * Every user setting, with its type, default and description.
 *
 * Keys are flat and dotted, like VS Code's settings.json ("window.pinnedOpacity").
 * Flat keys keep merging trivial: global settings, then an environment's, then a
 * document's, each simply overriding keys of the previous layer.
 *
 * Adding a setting = adding one line here. Its description and default are what
 * settings.json shows: listed there (commented out), in completion and on hover
 * (settingInfo.ts). The first part of the key is its section in the file.
 */
export const settingsSchema = z.object({
  'window.opacity': z
    .number()
    .min(0.2)
    .max(1)
    .default(1)
    .describe('Window opacity, from 0.2 to 1.'),
  'window.pinnedOpacity': z
    .number()
    .min(0.2)
    .max(1)
    .default(0.9)
    .describe('Window opacity while the window is always on top, from 0.2 to 1.'),
  'window.pinnedOverFullScreen': z
    .boolean()
    .default(false)
    .describe(
      'macOS: let an always-on-top window float over full-screen apps and follow you across Spaces.'
    ),
  'window.restoreWindowsWithin': z
    .number()
    .int()
    .min(0)
    .default(60)
    .describe(
      'Reopen the documents that were open when Asta quit, where they were, if it quit less than ' +
        'this many minutes ago. 0 never reopens them. Documents never saved (Untitled) are not reopened.'
    ),

  'editor.fontFamily': z
    .string()
    .default('ui-monospace, "SF Mono", Menlo, Consolas, monospace')
    .describe('Font family of the editor (any CSS font-family value).'),
  'editor.fontSize': z
    .number()
    .min(FONT_SIZE.min)
    .max(FONT_SIZE.max)
    .default(FONT_SIZE.default)
    .describe(
      'Editor font size in pixels. The title and status bars scale with it. Cmd+= and Cmd+- change it: ' +
        'here when one window is open, for that window only when several are. ' +
        "An environment's font size wins over this one."
    ),
  'editor.lineHeight': z
    .number()
    .min(1)
    .max(3)
    .default(1.6)
    .describe('Editor line height, as a multiple of the font size.'),
  'editor.wordWrap': z
    .enum(['off', 'on'])
    .default('off')
    .describe('Wrap long lines at the window edge. Toggle per window with Option+Z.'),
  'editor.tabSize': z
    .number()
    .int()
    .min(1)
    .max(8)
    .default(2)
    .describe(
      'Width of a tab, in spaces. Also the number of spaces Tab inserts when editor.insertSpaces is on.'
    ),
  'editor.insertSpaces': z
    .boolean()
    .default(false)
    .describe('Tab inserts spaces instead of a tab character, and indenting uses spaces.'),
  'editor.autoClosingBrackets': z
    .enum(['always', 'never'])
    .default('always')
    .describe(
      'Add the closing bracket when typing (, [, { or a backtick. Backspace between an empty pair deletes both.'
    ),
  'editor.autoSurround': z
    .enum(['languageDefined', 'never'])
    .default('languageDefined')
    .describe(
      'Typing *, _, ~, a backtick, $, a bracket or a quote with text selected puts it on both ' +
        'sides of the selection instead of replacing it. In code, only brackets and quotes.'
    ),
  'editor.autoClosingTags': z
    .boolean()
    .default(true)
    .describe(
      'Typing > at the end of a component\'s opening tag (<Callout title="x">) adds its ' +
        'closing tag (</Callout>) after the cursor. A self-closing tag (/>) gets none.'
    ),
  'editor.showFoldingControls': z
    .enum(['mouseover', 'always', 'never'])
    .default('mouseover')
    .describe('When to show the fold chevrons next to headings.'),
  'editor.foldFrontMatter': z
    .boolean()
    .default(true)
    .describe('Fold the front matter (the "---" block at the top) when a document opens.'),
  'editor.formatOnSave': z
    .boolean()
    .default(true)
    .describe('Format the document (tables, lists, headings, blank lines) when saving.'),
  'editor.typewriterMode': z
    .boolean()
    .default(false)
    .describe(
      "Keep the cursor's line in the middle of the window as you type; the text scrolls " +
        'instead. Also View > Typewriter Mode.'
    ),
  'editor.focusMode': z
    .boolean()
    .default(false)
    .describe(
      'Fade everything but the paragraph you are writing in. Also View > Focus Mode. The ' +
        'fade is --focus-mode-dim in editor.css (0.3).'
    ),
  'editor.padding': z
    .number()
    .min(0)
    .max(200)
    .default(24)
    .describe('Space around the text, in pixels.'),
  'editor.maxWidth': z
    .number()
    .int()
    .min(0)
    .max(1000)
    .default(0)
    .describe(
      'Maximum width of the text column, in characters, centred in the window. 0 uses the full width.'
    ),
  'editor.renderLineHighlight': z
    .enum(['line', 'none'])
    .default('line')
    .describe('Softly highlight the line the cursor is on (hidden while text is selected).'),
  'editor.cursorBlinking': z
    .enum(['smooth', 'blink', 'solid'])
    .default('smooth')
    .describe('How the cursor blinks: fades in and out, switches on and off, or stays on.'),
  'editor.scrollBeyondLastLine': z
    .boolean()
    .default(true)
    .describe('Let the last line scroll up to the top of the window.'),

  'markdown.preview.scrollPreviewWithEditor': z
    .boolean()
    .default(true)
    .describe(
      'Scroll the preview along with the editor. Scrolling the preview yourself stops it ' +
        'following until the editor scrolls again.'
    ),
  'markdown.preview.scrollEditorWithPreview': z
    .boolean()
    .default(true)
    .describe(
      'Scroll the editor along with the preview when you scroll the preview. Touching the ' +
        'editor (scrolling, clicking, typing) stops it following.'
    ),
  'markdown.images.folder': z
    .string()
    .default('assets')
    .describe(
      'Where images pasted or dropped into a document are saved: a folder relative to ' +
        "the document's (empty: beside the document), or an absolute path."
    ),
  'markdown.preview.markEditorSelection': z
    .boolean()
    .default(true)
    .describe(
      "Mark the block that holds the editor's cursor in the preview (a bar in its margin, " +
        'styled by .asta-cursor-block in preview.css).'
    ),
  'markdown.preview.doubleClickToSwitchToEditor': z
    .boolean()
    .default(true)
    .describe(
      'Double-click in the preview to switch to the editor, with the cursor on what was ' +
        'clicked.'
    ),
  'markdown.math.enabled': z
    .boolean()
    .default(true)
    .describe(
      'Show $...$ and $$...$$ as math (KaTeX) in the preview, exports and rich text ' +
        'copied. Prices such as "$5 to $10" stay text (a closing dollar cannot follow a ' +
        'space or come before a digit); write \\$ for a dollar that must stay text.'
    ),
  'markdown.copyRichText': z
    .boolean()
    .default(true)
    .describe(
      'Copy and Cut put the text as the preview shows it beside the Markdown, for mail ' +
        'and word processors; apps that read plain text still get the Markdown. "Copy as ' +
        'Markdown" copies the Markdown alone.'
    ),
  'markdown.export.pdf.pageSize': z
    .enum(['Letter', 'Legal', 'Tabloid', 'A3', 'A4', 'A5'])
    .default('Letter')
    .describe(
      'Page size of Export as PDF: Letter (8.5 x 11 in), Legal (8.5 x 14 in), Tabloid ' +
        '(11 x 17 in), or A3, A4, A5.'
    ),

  'workbench.accentColor': z
    .enum(['blue', 'purple', 'pink', 'red', 'orange', 'yellow', 'green', 'graphite'])
    .default('blue')
    .describe(
      'The colour of the cursor, the selection, links in the preview and the highlights in ' +
        'the bars. For any other colour, set --accent in editor.css and preview.css.'
    ),
  'workbench.statusBar.visible': z
    .boolean()
    .default(true)
    .describe('Show the status bar at the bottom of the window.')
})

export type Settings = z.infer<typeof settingsSchema>
export type SettingKey = keyof Settings

export const DEFAULT_SETTINGS: Settings = settingsSchema.parse({})
