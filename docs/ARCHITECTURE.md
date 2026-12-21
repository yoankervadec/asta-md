# Architecture

Asta is an Electron app with three processes, plus a folder of code they share.

```
src/
  shared/     Pure TypeScript used by every process (no Node, no DOM)
    commands/      Catalog of every command (ids, titles)
    keybindings/   Key parsing, default bindings (VS Code format), `when` clauses
    settings/      Settings schema (zod) and validation
    ipc/           The typed contract for every message between processes
    markdown/      Markdown parser (same as the editor's), MarkdownStructure (what
                   each line is), format/ (MarkdownFormatter and its passes),
                   table/ (MarkdownTable model, TableEditor for Tab/Enter editing),
                   list/ (ListEditor: Tab/Shift+Tab nest and unnest list items),
                   headingSlug (GitHub-style heading anchors), headings (a text's
                   headings and their anchors, outside the editor), taskItem (a
                   task item's box: "[ ]", "[x]")
    links/         LinkTarget: where a link goes (a heading, the web, a file);
                   linkDestination (the destination being typed, path encoding)
    text/          TextDiff (text -> minimal edits), displayWidth, LineIndex (offset -> line)
    languages/     documentLanguage: a document's language (Markdown, JSON, CSS) from its
                   file name
    components/    Custom components: ComponentDefinition (one file), ComponentSet (what
                   a document can use), ComponentCallParser, Template, ComponentExpander,
                   ComponentDocument (whole-document checks, completion context),
                   MappedText (expanded text that knows its document lines)
    preview/       MarkdownItRenderer (the preview's MarkdownRenderer: footnotes, math),
                   diagrams (placeholders for the page to draw), DocumentResources
                   (where a document's images are), ScrollMap (scroll sync: a line <->
                   a height in the page), sourceMarkers (the line markers in its HTML),
                   matchEnds (what a preview update can keep), taskLists (task
                   items as checkboxes)
    syntax/        tokenClasses (the tok-* classes of highlighted code), CodeHighlighter
                   (the preview's code blocks, with the editor's parsers)
    events/        Emitter<T>, Disposable
  main/       Node side: windows, files, menus, settings file
    app/           AstaApp: composition root and app lifecycle
    windows/       DocumentWindow (one per file), PreviewWindow (owned by one), AppWindow
                   (either), WindowPin (each window's own pin), WindowManager,
                   WindowSession (reopening the last session), WindowArranger (moving
                   windows: presets, side by side), pages (loading a page),
                   windowLayout (where windows go: pure geometry)
    commands/      CommandService + command contributions (File, Window, Settings)
    menu/          MenuBuilder (abstract) + Mac / Windows subclasses; ContextMenus (the
                   right-click menu) and ContextMenuBuilder, likewise per OS
    platform/      Platform interface + Mac / Windows implementations
    ipc/           IpcRouter (renderer -> main), RendererConnection (main -> renderer)
    documents/     TextFileService (atomic writes), saveImage (pasted and dropped images)
    links/         LinkOpener (follows a document's links: browser, Asta, other apps),
                   linkSuggestions (files to link to, another file's headings)
    export/        DocumentExporter (Export as HTML and PDF), ExportPage (the preview
                   page, hidden, rendering a document once for export)
    files/         WatchedTextFile (user files created from a template, reloaded live)
    environments/  EnvironmentService (the environments folder), Environment (one of
                   them), WindowEnvironment (which one a window uses, effective
                   settings and styles), folderEnvironment (.asta.json lookup and writing)
    components/    ComponentFolder (a components/ folder, read and reloaded live)
    settings/      SettingsService (settings.json)
    state/         AppStateStore (state.json: what the app remembers, not settings),
                   RecentFiles
    styles/        UserStyleService (editor.css, preview.css), templates
    welcome/       WelcomeTour (Help: Welcome: a fresh copy of the shipped tour)
    protocols/     DocumentResourceProtocol (serves images from disk to the preview)
  preload/    Exposes the typed bridge as `window.asta`; generic, rarely changes
  renderer/   The pages: the editor window (CodeMirror and React, entry main.tsx) and
              the preview window (plain DOM, entry preview/main.ts)
    app/           Workbench: composition root for one window; WorkbenchLayout (which
                   bars are shown)
    commands/      CommandRegistry + command contributions (Document, Editor, Format, View)
    commandBar/    CommandBar (what the bar lists and runs), fuzzyMatch
    clipboard/     RichCopy (rich text beside the Markdown on Copy and Cut),
                   copiedMarkdown (what a copy renders), RichHtml and richStyles
                   (rendered HTML as mail and word processors keep it)
    document/      DocumentSession: name, path, dirty state
    environment/   DocumentEnvironment: reports and edits `env:` in the front matter
    editor/        EditorController (owns CodeMirror), extensions, theme, highlighting,
                   folding, currentLine, EditorOptions (runtime options), EditorStatus
                   (cursor, words, scroll: feeds the bars), SectionTrail (the headings
                   above the cursor, for the status bar), custom editing commands,
                   tableCommands (finds the table at the cursor, applies TableEditor),
                   listCommands (same for lists and ListEditor), markdownSyntax,
                   EditorLanguage (the document's language, in a Compartment),
                   EditorScroller (where the editor is scrolled to, as a line, and
                   following the preview), outline (headings), reveal (taking the
                   cursor somewhere), links + LinkFollower (Cmd+click), LinkAssist
                   (suggestions in a link's destination), ImagePaster,
                   writingModes (typewriter, focus), wordCount (prose only),
                   taskItems (ticking a box clicked in the preview)
    shortcuts/     ShortcutCatalog (every shortcut, by category, filtered),
                   ShortcutSheet (the Keyboard Shortcuts overlay)
    format/        DocumentFormatter (applies the formatter as one undoable edit)
    keybindings/   KeybindingService (rules -> CodeMirror keymap), ContextKeyService
    components/    ComponentStore (the ComponentSet this document can use)
    preview/       PreviewSync (editor side: the text, and scrolling both ways, while a
                   preview is open); PreviewPage (the preview page's composition root),
                   PreviewView, PreviewScroller (follows the editor, reports its own
                   scrolling), CursorMarker (the editor's cursor block), markedBlocks,
                   DiagramRenderer (draws Mermaid diagrams), PageExport and
                   exportFonts (the standalone page of an export)
    settings/      SettingsStore, AppearanceController (settings -> CSS variables),
                   UserStyleController (injects editor.css)
    styles/        App CSS, all inside the `app` cascade layer
    window/        WindowStateStore (always on top...)
    notice/        Notice: a short message that goes away by itself
    base/          Store<T> + useStore(): how services feed React; ScrollGlide (smooth
                   scrolling toward a moving target)
    ui/            React components (thin: they read stores and run commands)
```

## Goals

Asta sits between macOS TextEdit and the VS Code editor: the bare blank window of the
first, the features of the second.

- **Always a bare window.** No sidebars, toolbars or tabs. Every feature is reached
  through a command (a palette, Cmd+K or similar, and keybindings), not through UI that
  stays on screen. UI that must appear is transient: a palette, a popover, a sheet.
- **Customizable.** As much as possible is a setting, a keybinding or user CSS.
- **Native on macOS, ready for Windows.** It should feel like a Mac app, with every
  platform difference kept behind `Platform` and `MenuBuilder` so a Windows version
  stays a matter of adding subclasses.
- **One window per file.**
- **Built to last.** Object-oriented, small classes with one job, dependencies passed in.
  Taking longer to do it right is fine; quick hacks are not.

### Roadmap

| Feature                                                                   | Status                                    |
| ------------------------------------------------------------------------- | ----------------------------------------- |
| One window per file                                                       | Done                                      |
| Collapsible sections on headings                                          | Done (`editor/folding.ts`)                |
| Syntax highlighting in fenced code blocks and raw HTML                    | Done (`syntax/tokenClasses.ts`)           |
| Custom CSS for the editor, reloaded live                                  | Done (`editor.css`)                       |
| Command bar (bottom left, Cmd+Shift+P)                                    | Done (`commandBar/`)                      |
| Preview, opened by a command                                              | Done (`preview.css`, Preview below)       |
| Custom CSS for the preview, reloaded live                                 | Done (`preview.css`)                      |
| Spelling in French and English                                            | Partial: native checker, system languages |
| Grammar in French and English                                             | To do                                     |
| Custom components with properties (e.g. a header reused across documents) | Done: editor and preview (`components/`)  |
| Environments: document types with their own settings and components       | Settings and CSS done; components to do   |

Design with the unfinished items in mind: components will need one model shared by
the editor and the preview, and spelling and grammar will need a per-document language.

Limits of the native spell checker, which our own checker (needed for grammar anyway)
will remove:

- It follows one system language (en_CA here: "summarise" is flagged).
- An edit made by CodeMirror rather than typed (Backspace, Delete, commands) loses
  the underlines in the rest of that text node, usually the rest of the line.
  CodeMirror rewrites the whole node (`TextTile.sync` sets `nodeValue`), and
  Chromium drops the spelling marks of replaced text. They come back when the words
  are typed again. Patching CodeMirror to write only the changed characters was
  considered and left out.
- On macOS, Electron gives no suggestions with the misspelled word; the context menu
  asks the page's `webFrame.getWordSuggestions` instead.

### Temporary plan

UI and UX work, one branch per phase, built in this order. Each phase is tested in
`npm run dev` before it is merged. Delete this plan once it is done, moving lasting
findings into the sections below.

1. **Link suggestions.** Done (`editor/LinkAssist.ts`). After `](` (and in a reference definition), suggest files
   from the document's folder and below, by relative path, images too for `![](`;
   after `#`, the target's headings (the document's own for `](#`, another
   Markdown file's for `](file.md#`), with the same slugs as the preview
   (`HeadingSlugger`). A CodeMirror completion source beside `componentAssist`;
   main lists files and reads headings (new `MainApi` messages), skipping hidden
   folders and capping the count. Paths with spaces are percent-encoded, as
   `saveImage` writes them.
2. **Local history.** Each save keeps a copy of the text, by document, in the user
   data folder (`history/`, one folder per file path, named by date). "Restore
   Earlier Version..." lists them in the command bar (date, size, first changed
   line) and replaces the editor's text with the one chosen, as one undoable edit,
   without saving. Old copies are pruned (setting for how many days; identical
   texts are not kept twice). Survives a rename through Save As? Decide.
3. **Autosave.** Settings `files.autoSave` (`off`, `afterDelay`, `onFocusChange`) and
   `files.autoSaveDelay` (ms), as VS Code names them. Never for a document never
   saved; a failed autosave says so once, without a dialog for every attempt. Works
   with local history (no copy per autosave: one per pause, or per focus change).
4. **Current section in the status bar.** Done (`editor/SectionTrail.ts`). The headings above the cursor, as a trail
   ("Intro > Setup"), from the syntax tree (`documentHeadings`, `headingAt`). A click
   on it opens Go to Heading, preselected. Shortened from the left when too long;
   follows `workbench.statusBar.visible`.
5. **Fold to level.** Done (`editor/folding.ts`). Commands "Fold Level 1" ... "Fold Level 6", "Fold All", "Unfold
   All" (VS Code ids: `editor.foldLevel1`..., `editor.foldAll`, `editor.unfoldAll`),
   with VS Code's Cmd+K Cmd+1... chords where free. Uses the heading folds of
   `editor/folding.ts`; a cursor a fold would hide moves to its heading.
6. **Task lists.** Done (`preview/taskLists.ts`). `- [ ]` and `- [x]` render as checkboxes in the preview (a
   markdown-it plugin or rule), and in exports, disabled there. A click in the
   preview sends its source line (as `preview:revealInEditor` does) and the editor
   toggles the box in the text, as one undoable edit, without moving the cursor.
7. **Copy as rich text.** Done (`clipboard/RichCopy.ts`). Copy and Cut put HTML beside
   the plain text (`markdown.copyRichText`); "Copy as Markdown" copies the plain
   text alone. No command for the whole document: Select All, then Copy.
8. **Footnotes, math and diagrams in the preview.** Done (Preview: Footnotes, Math,
   Diagrams). Only math is a setting (`markdown.math.enabled`): dollars appear in
   prose. Not done: highlighting math in the editor.

## Principles

- **Composition roots.** `AstaApp` (main) and `Workbench` (renderer) create every
  service and pass dependencies in through constructors. No other class creates
  services or reaches for globals.
- **Everything is a command.** Menus, keybindings and the command bar only refer
  to command ids. A command runs where its work happens; if one side has no handler,
  it forwards the command to the other side.
- **Platform differences live in `Platform` / `MenuBuilder` subclasses**, never as
  `process.platform` checks scattered across the code.
- **React is a view layer.** Services are plain classes extending `Store<T>`;
  components read them with `useStore()`. The document text lives in CodeMirror,
  never in React state.
- **Shortcuts are defined once**, in `shared/keybindings/defaults.ts`, and handled in
  one place: the renderer's `KeybindingService`. Electron gives the page the first
  chance at every key, so when a binding runs the native menu never sees the key.
  The menu only displays shortcuts, and handles them when the editor is not focused.

## How to...

### Add a command

1. Add a descriptor to `Commands` in `shared/commands/commands.ts` (reuse the VS Code
   id if one exists).
2. Register a handler in a contribution: `main/commands/*Commands.ts` if it needs
   Node or windows, `renderer/src/commands/*Commands.ts` if it needs the editor.
   New area? Create a new contribution class and add it in `AstaApp` / `Workbench`.
3. Optional: bind a key in `shared/keybindings/defaults.ts`, and add it to a menu with
   `this.command('yourKey')` in `main/menu/MenuBuilder.ts` (or a subclass).

Every command appears in the command bar (Cmd+Shift+P) as "Category: Title", with its
shortcut. Give the descriptor `palette: false` if it only makes sense from a key
(Tab in a table...).

### Add a setting

1. Add one line to `settingsSchema` in `shared/settings/schema.ts`, with a default and
   a description.
2. Read it where needed: `settings.settings['x.y']` in main, `useStore(workbench.settings)`
   or `workbench.settings.current` in the renderer. Visual settings: map it to a CSS
   variable in `AppearanceController`.

### Add a keybinding, or a condition on one

Add a rule to `shared/keybindings/defaults.ts`. To limit it, give it a `when` clause
using context keys (`editorHasSelection`, `editorHasMultipleSelections`,
`editorTextFocus`, `editorLangId`). New context key: `contextKeys.register('name', () => value)` in the
renderer, usually from the feature that owns the state.

### Add an editor command

Add it to the catalog, then one line to the `EDITOR_COMMANDS` table in
`renderer/src/commands/EditorCommands.ts`, mapping it to a CodeMirror command. If
CodeMirror has none, write it in `editor/editingCommands.ts` (as a `StateCommand`
when possible, so it can be unit-tested without a browser).

### Add a runtime editor option

Settings that change the editor while it is open go through `EditorOptions`: one
Compartment per option, reconfigured when settings change. No need to recreate the
editor, so undo history and cursors survive.

### Add a message between processes

1. Add a line to `MainApi`, `RendererApi` or `RendererEvents` in
   `shared/ipc/contract.ts`.
2. Implement it: `router.handle(...)` in `AstaApp.registerIpc` for `MainApi`;
   `bridge.handle(...)` / `bridge.on(...)` in the renderer for the other two.
   The preload never needs to change.

### Add a formatting rule

Write a `FormatPass` in `shared/markdown/format/passes.ts` and add it to
`MarkdownFormatter.defaultPasses()`. A pass edits `document.lines` in place and checks
`document.roles` to skip what it must not touch (`verbatim` lines: code, math, HTML,
front matter). To ask for blank lines around something, add its lines to
`blankBefore` / `blankAfter` instead of inserting lines yourself: only the
`BlankLinePass` changes the number of lines, so line indices from the parsed
structure stay valid until then. Add a case to `MarkdownFormatter.test.ts` first.

### Support another OS

Write a `Platform` implementation and a `MenuBuilder` subclass, and return them from
`main/platform/createPlatform.ts`.

## Key flows

**Save (⌘S).** The menu runs `workbench.action.files.save` in main. Main has no handler,
so it forwards the command to the focused window's renderer. `DocumentSession` runs its
save participants (format on save, if `editor.formatOnSave` is on), then takes a
snapshot (text + revision number) and sends it to main. `DocumentWindow.save` asks for
a path if needed, writes atomically, and emits `document:saved` with the revision. The
renderer marks exactly that text as saved, so anything typed during the save stays
"Edited".

**Close with unsaved changes.** `DocumentWindow` blocks the close and shows the
Save / Don't Save / Cancel sheet. To save, it asks the renderer for a snapshot
(`document:getSnapshot`), saves, then closes. If this happens during Quit, `AstaApp`
resumes the quit once the window is dealt with, or abandons it on Cancel.

**Format.** `MarkdownFormatter` turns text into text: it parses once with the editor's
own parser (`MarkdownStructure` labels every line), then runs its passes. Nothing
inside code, math, raw HTML or front matter changes, and formatting twice changes
nothing. `DocumentFormatter` diffs old and new text (`TextDiff`) and applies only the
differences in one transaction, so a single undo reverts it and the cursor stays put.

**Tables.** Tab, Shift+Tab and Enter are bound to `asta.table.*` commands. They look
for a table around the cursor in the syntax tree; if there is none they return
`false` and the key keeps its usual meaning. Otherwise `TableEditor` (pure strings)
rebuilds the aligned table and says where the cursor goes, and the editor applies it.

**A key press.** CodeMirror's keymap (built by `KeybindingService` from the rules) gets
the key first. If a rule matches and its `when` clause holds, the command runs (locally,
or forwarded to main) and the key is consumed. If not, CodeMirror's standard keys
(arrows, word moves...) apply, then the native menu as a last resort. On macOS,
Option+letter bindings are matched separately, because those keys type characters.

## Environments

An environment is a named kind of document ("lecture", "journal") with its own
settings, stylesheet and (soon) components (see Components below). Each one is a folder:

```
<app data>/environments/lecture/
  settings.json   overrides on top of the global settings.json
  editor.css      applied after the global editor.css
  preview.css     applied after the global preview.css
  components/     replaces global components of the same name
```

**Which environment a document uses.** `env: lecture` in its front matter; otherwise
the nearest `.asta.json` (`{ "env": "lecture" }`) in its folder or a parent folder,
as with `.editorconfig`. A nearer `.asta.json` without `env` opts out of a parent's
default. "Set Folder Environment..." writes the document's own folder's `.asta.json`
(keeping other keys and comments); clearing it removes `env`, then the file once empty,
or leaves `{}` when a parent folder has a default to opt out of. A name with no folder shows struck through in the status bar and changes
nothing until the environment is created.

**Who decides.** Main does: `WindowEnvironment` (one per window) reads the front matter
of the opened file, looks up `.asta.json` (again on Save As and on window focus, so
edits to it are picked up without watching every folder), loads the environment and
computes the effective settings (`{ ...global, ...environment.overrides }`). The
window, the renderer's `SettingsStore` and the user stylesheets all receive only the
effective result, so no other code knows environments exist. The renderer's
`DocumentEnvironment` reports `env:` changes as the user types (after a short pause)
and rewrites that line when "Change Environment..." picks another one.

**Environment settings are validated once,** when the file loads
(`SettingsResolver.resolveOverrides`): invalid values are dropped and reported, so the
global value applies. Names are restricted to letters, digits, spaces, `-` and `_`,
since they are folder names.

## Components

A component is a reusable piece of Markdown or HTML with parameters, a much simpler
take on a React component. Each one is a file named after it:

```
<app data>/components/Header.md                         global
<app data>/environments/lecture/components/Header.html  replaces it in "lecture"
```

The extension sets the language of the body. Names are PascalCase: the capital
letter is what tells `<Header />` (a component) from `<header>` (HTML).

**A component file** has optional YAML front matter, then the template:

```markdown
---
description: Course header
params:
  title: # required
  date: '' # default value
  teacher: { default: '{{ doc.author }}', description: Who teaches }
---

<style>
  .course { border-bottom: 1px solid; }
</style>
<header class="course" style="color: {{ color }}"><h1>{{ title }}</h1></header>
```

Slots are `{{ param }}`, `{{ doc.key }}` (the document's front matter, empty when
absent) and `{{ children }}`, and nothing more: no expressions, conditions or loops.
Values are HTML-escaped in `.html` components and inserted as written in `.md` ones.
Styles live in the component file: inline `style` attributes, which can use slots,
and `<style>` blocks, which are taken out of the body and added to the page once,
however many times the component is used. There is no separate CSS file.

**Using one** in a document:

```markdown
<Header title="Thermodynamics" date="2026-01-12" />

<Exercise level="2">
Compute the **entropy**.
</Exercise>
```

`ComponentCallParser` finds calls, skipping code and HTML comments with the shared
Markdown parser. A bare attribute (`compact`) means `"true"`. `ComponentSet.check`
reports unknown components, missing required parameters and unknown attributes. The
editor's diagnostics will use it too.

**Expansion** (`ComponentExpander`, for the preview and exports) takes a
`MarkdownRenderer` so that it stays independent of any particular renderer. A Markdown
component's output is spliced into the text and read again, so it can call other
components. An HTML component's output must not go through the Markdown renderer,
which would read its indentation as code and stop at its blank lines. It is left as a
placeholder word and put back after rendering. The children of an HTML component are
rendered to HTML before they are inserted. A problem never stops the expansion: that
part renders empty and is reported, at its place in the document or at the call that
produced it.

**Loading.** In main, a `ComponentFolder` reads one `components/` folder and reloads
it live: the global folder (created on first launch) and one per `Environment`
(created with the environment; an older environment's folder is picked up once
it exists, because the parent folder is watched too). Problems in a file go to the
terminal when its text changes, as for `settings.json`. `WindowEnvironment` layers
the two (`layerComponentSources`) and sends the files themselves, not parsed
objects, in the initial state and with `components:changed`. The renderer's
`ComponentStore` parses them into a `ComponentSet`.

**In the editor** (`editor/ComponentAssist.ts`):

- **Completion.** Component names after `<` and a capital letter, or after a lone
  `<` with Ctrl+Space. At the end of a line, the whole tag is inserted, with the
  required parameters and the cursor in the first one's quotes. Inside a tag, the
  parameters not yet given are offered.
- **Diagnostics.** Unknown components, missing or unknown parameters, and unclosed
  tags are underlined, with the message on hover. They are checked again when a
  component file changes: the store dispatches a `componentsChanged` effect, which
  the linter's `needsRefresh` turns into a new check (`forceLinting` alone only
  hurries a check an edit already scheduled). An unknown name is only a warning, and a malformed tag is
  reported only for a known component, because `List<String>` in prose is not a
  mistake. For the same reason, the expander shows an unknown tag as it was typed.
- **Closing tags.** Typing `>` at the end of a component's opening tag adds
  `</Name>` after the cursor (`closingTags.ts`, an input handler;
  `openingTagBefore` decides). Not after `/`, for HTML, in code, with several
  cursors, or when the closing tag already follows. `editor.autoClosingTags`.
- **Quick fix.** An unknown component's warning offers "Create <Name>" (a
  diagnostic action: a button in its hover, and in "Quick Fix..." (Cmd+.,
  `editor.action.quickFix`), which lists the fixes at the cursor, `quickFix.ts`).
  It runs New Component with that name, asking only where and in which language.
- **Hover.** Over a known component's name, its description, language and
  parameters; over an attribute, that parameter (`hoverAt`). Built as text nodes:
  descriptions are the user's.
- **"Go to Component..."** (F12, VS Code's Go to Definition) opens the file of the component under the cursor, or of
  one picked from a list. Main opens it (`components:open`), the environment's
  first. **"Show Components Folder"** reveals the global folder.
- **"New Component..."** asks for a name (typing `header` offers `Header`; picking an
  existing component opens it), where it goes (global or the document's environment,
  when it has one), and a language. Main writes the file from
  `main/components/templates.ts`, whose guide sits in YAML comments so none of it
  reaches the output, and opens it. It never overwrites an existing file.

The logic that decides things is pure and tested in `shared/components/ComponentDocument.ts`;
`ComponentAssist` only adapts it to CodeMirror. Completion is turned on in
`baseExtensions`, before the KeybindingService's keymap, so that while a menu is open
its keys (Enter, arrows, Escape) take precedence.

In the preview, `PreviewPage` runs the expander with `MarkdownItRenderer` (line
markers on, for the scroll sync: see Preview) on every update, and puts the
components' `<style>` blocks in the `components` cascade layer.

## Preview

"Open Preview" (Cmd+Shift+V, `markdown.showPreview`) opens the document's preview in
a window of its own, beside the document (`previewBounds`: right, else left, else
cascaded). From the preview, the same shortcut returns to the document. "Open Preview
to the Side" (Cmd+K V, `markdown.showPreviewToSide`) opens it if needed, then splits
the document's screen in the middle: the document on the left, the preview on the
right, both at full height (`sideBySideBounds`), taking them out of full screen first.
The preview is owned by its `DocumentWindow`: one per document, closed with it.

**Data flow.** Main asks the editor for its text (`document:getText`), opens the
`PreviewWindow` with it, and sets `previewOpen` in the window state. From then on,
the editor's `PreviewSync` sends the text after each pause in typing
(`preview:setText`), and main passes it on. Nothing is sent while no preview is open.
The preview page renders it itself (components, then markdown-it), so typing never
waits for rendering. Stylesheets, components and the environment come from the
document's `WindowEnvironment`, which the `PreviewWindow` follows.

**Its own page and contract.** `preview.html` is a second entry of the renderer
bundle, with no CodeMirror or React. It speaks `PreviewApi` / `PreviewEvents`
(`shared/ipc/contract.ts`), not the editor's channels: `IpcRouter.handlePreview`
receives its messages with the `PreviewWindow` that sent them.

**Commands from the preview.** Menu commands carry both the document (`window`) and
the window they were given in (`surface`). Commands about the window itself (Close
Window, Developer Tools) act on the surface; renderer commands (Undo, Find...) are
not forwarded from the preview, because they would act on the editor out of sight.

**Safety.** The document's raw HTML is shown as is, so the page's
Content-Security-Policy allows no script but the page's own (no inline scripts, no
event handler attributes). Web links open in the browser. Images may come from the
web and, through `asta-resource:`, from disk; nothing but images is served from disk.

**Images.** The page comes from the bundle (or the dev server), not from the
document's folder, so before the HTML goes in, `PreviewView` resolves each
`<img src>` with `DocumentResources`: relative paths (`figure.png`, `../img/a.png`),
absolute paths and `file:` URLs become `asta-resource://local/<path>` URLs, which
`DocumentResourceProtocol` (main) serves from disk, images only, by extension. The
rewriting happens in a `<template>`, whose content is inert, so nothing is fetched
from the wrong place first. Web images (`https:` and `http:`) and `data:` URLs load
as they are. A document never saved has no folder: its relative images load once it
is saved.

**Scroll sync.** The preview and the editor follow each other's scrolling,
through places in the text rather than pixels. Each way has its setting:
`markdown.preview.scrollPreviewWithEditor` and
`markdown.preview.scrollEditorWithPreview` (VS Code's names, both on).

- **Which lines each block shows.** `MarkdownItRenderer({ sourceMarkers: true })`
  surrounds each block that has a markdown-it line map with HTML comments
  (`<!--asta-lines 4-6-->` ... `<!--/asta-lines-->`, `sourceMarkers.ts`).
  Comments, because they can wrap what has no single element (raw HTML, a
  component's output) and CSS ignores them. The lines are document lines: the
  expander builds its text as a `MappedText`, whose pieces are either copied
  from the document (line for line) or produced by a call (all its lines map to
  the call's lines), and hands the renderer its `SourceLines`. The front matter
  offset comes for free; the children of an HTML component, rendered on their
  own, map to their own lines; an HTML component's placeholder paragraph has
  markers that end up around the component's output once it is put back.
- **Who leads.** The window the user touched last: scrolling, clicking or
  typing in the editor, or scrolling, clicking or a scroll key in the preview.
  Only the leader reports its scrolling; the follower's own scrolling is the
  leader's, so it is not reported back, and the two never chase each other.
- **Where the editor is.** `EditorScroller` reads a fractional line (2.5:
  halfway down the third line, which matters for long wrapped paragraphs) at an
  anchor that slides from the top of the viewport (scrolled to the top) to its
  bottom (scrolled to the end), plus where that anchor is (`viewportFraction`).
  It fires in CodeMirror's measure phase, at most once a frame, and only when
  the scroll offset or the editor's size changed: Chromium sends scroll events
  while typing too. Following the preview, it computes the inverse with
  CodeMirror's line blocks (folds included) and glides there.
- **Messages.** `PreviewSync` sends `preview:setScroll` when the editor
  scrolls ("follow me"), and the position with each text (`preview:setText`),
  which only keeps a following preview in place. `PreviewWindow` keeps the last
  of each for a page still loading. The other way, the preview sends
  `preview:didScroll` while it leads; its `DocumentWindow` passes it on to the
  editor as `preview:scrolled`, and `PreviewSync` has the editor follow if the
  setting says so.
- **The preview.** `PreviewScroller` measures the marked blocks once per layout
  (an element's box, not a Range between siblings: those count their siblings,
  which is quadratic on a long page) into a `ScrollMap`: each block's first
  line at its top, the line after its last at its bottom, lines in between in
  proportion, line 0 at the top of the page; out-of-order blocks (columns) are
  dropped so heights only grow. It puts the editor's line at the same place in
  its own viewport. An editor scroll glides there (`ScrollGlide`: exponential
  easing, 40 ms time constant, which absorbs positions arriving unevenly, with
  the target read again every frame); a new text, an image loading or a resize
  puts it back at once, before paint. Scrolling the preview yourself (wheel,
  scroll keys, a click) stops it following until the editor scrolls again, and
  makes it report its place (`ScrollMap.positionAt`, the inverse) once a frame.

**Updates.** Each text update renders the whole text again (components, then
markdown-it: about 30 ms for 3,600 lines), but `PreviewView.show` replaces only
the top-level blocks that changed: `matchEnds` keeps what the old and new page
share at their start and end (compared without line markers), and kept blocks
get their markers' new line numbers in place. Typing in a paragraph then lays out
about 1 ms instead of 22 ms; adding a block still moves everything below it
(about 20 ms). Kept images and open `<details>` stay as they are.

**The editor's cursor.** `CursorMarker` draws a bar (`.asta-cursor-bar`) in the
left margin beside the innermost block holding the cursor's line, and gives that
block's elements `asta-cursor-block` (setting `markdown.preview.markEditorSelection`).
The bar lives in the scroller, beside the document, so `:first-child` rules are
untouched. `PreviewSync` sends the line when it changes (`preview:setCursor`), or
with the next text once the text changed, so it always refers to the text shown.

**Back to the editor.** A double-click sends the line under the mouse
(`ScrollMap.lineAt`), the word and the text before it (`preview:revealInEditor`);
main focuses the document (setting `markdown.preview.doubleClickToSwitchToEditor`),
and the editor puts the cursor on that word (`positionOfLine`, looking at nearby
lines: a wrapped paragraph maps to its lines in proportion).

**Links.** Headings get GitHub-style ids (`headingIds`, `HeadingSlugger`). A click on
`#anchor` glides the preview there (the editor follows); every other link goes to
main (`preview:openLink`, `LinkOpener`), as from the editor.

**Task lists.** `- [ ]` and `- [x]` items render as checkboxes (`taskLists`, a
markdown-it rule, with GitHub's classes). A click on one changes the text, not
the box: the page sends its item's line, read from the marker before the `<li>`,
and the state asked for (`preview:setTask`); main passes it to the editor
(`editor:setTask`), which changes that one character as one undoable edit,
without moving the cursor, and only if the line still holds a task whose box
says otherwise. The next render shows it. Exports disable the checkboxes.

**Code blocks.** `CodeHighlighter` colours fenced code with the editor's parsers
(`@codemirror/language-data`) and classes (`tokenClasses`), so code looks the
same in both windows and `styles/syntax-tokens.css` colours both. Parsers load on
demand and rendering cannot wait: a block in a language not loaded yet renders
plain, and the page renders again once its parser is there (`onDidLoad`). The
last 200 highlighted blocks are kept, so typing elsewhere parses no code again.
A block with no language, or an unknown one, stays plain.

**Footnotes.** `Text[^1]` and `[^1]: A note.` (markdown-it-footnote, always on):
the notes are listed at the end of the page, linked both ways (`#fn1`, `#fnref1`,
followed by `revealId` like headings). They get no line markers: they are out of
the order of the text, and the ScrollMap keeps only blocks in order, so one at
the end would push out every block after its line. Their lines in the editor
map between the blocks around them.

**Math.** `$...$` and `$$...$$` (`@vscode/markdown-it-katex`, KaTeX), when
`markdown.math.enabled` (the default; VS Code's name). Prices stay text: a
closing dollar cannot follow a space or come before a digit, so "$5 to $10" is
no formula; `\$` keeps any dollar. A formula KaTeX cannot read shows its error
in its place. The setting reaches the page in its initial state and with
`preview:math`, which renders again with a new renderer. KaTeX's stylesheet
(`styles/math.css`) is imported into the `app` layer, so preview.css wins over
it. Its fonts load by CSS `url()`, which an export cannot reach: the export
page embeds the fonts it used (`document.fonts`, loaded ones; `exportFonts.ts`),
the WOFF2 of each, read by main from the app's own pages (`preview:readFont`,
`readPageFont`: fonts inside the bundle or the dev server only). Rich text copied
renders math as MathML alone (`math: 'mathml'`), which needs no stylesheet. One
KaTeX: an `overrides` entry in package.json makes the plugin use ours.

**Diagrams.** A ` ```mermaid ` fence renders as a placeholder showing its
source (`diagrams.ts`), which `DiagramRenderer` draws after each update: Mermaid
is loaded the first time a page has a diagram (it is large, in chunks of its
own), and draws one diagram at a time, `securityLevel: 'strict'`, in the page's
font, in its `dark` theme when the system is dark (drawn again when that
changes). The source stays in the placeholder, hidden; a source Mermaid cannot
read stays shown, with the error below it. Pictures are cached by source and
theme (50), and the incremental update keeps unchanged blocks with their
pictures, so typing elsewhere draws nothing again. The scroll sync follows a
picture's arrival like an image's (a resize). Mermaid's `--mermaid-*` CSS
variables restyle diagrams from preview.css. Outside the preview (rich text
copied), a diagram is its code block.

**Export.** Export as HTML and Export as PDF (File menu) start from one standalone
page, made by the preview page itself so an export looks like the preview:
`DocumentExporter` opens it hidden (`ExportPage`), with `export` in its initial
state. The page renders once, waits for its code parsers and diagrams (drawn
in the light theme, on white: an export is read in either scheme), and sends back
(`preview:exported`) its content without line markers, inside every stylesheet it
uses as text (built-in, components', the user's: `stylesText`; the fonts it used
embedded, see Math), its images from disk
embedded as data: URLs (`preview:readImage`, by the resource protocol's rules; web
images stay links). The page allows no script, as the preview. HTML writes that
page, which follows the reader's light or dark scheme; PDF prints it from a hidden
window with scripts off, its dark rules left out (paper is light), on
`markdown.export.pdf.pageSize`, with 0.75 in margins. `preview-export` on the root
lets the page flow instead of scrolling in a frame, and `@media print` in
preview.css makes it white and full width; a user's preview.css can restyle both.

**Not yet:** an image changed on disk may keep its old look until the preview is
reopened (the page caches it).

## Windows

**Pins.** Each window has its own `WindowPin` (pinned state, opacities,
`platform.setFloating`): a document and its preview are pinned apart. A preview
opens unpinned and is not saved in the session. Its title bar button runs the
command through `preview:executeCommand`, which main runs with the preview as
`surface`; the menu checkmark follows the focused window.

**Moving.** Window presets (Window > Move & Resize: Left Third, Right Third, Full
Height, Full Width) act on the focused window, document or preview. They are in
the menu so they also work from the preview, which has no KeybindingService.
`presetBounds` (`windowLayout.ts`) computes them; `WindowArranger` leaves full
screen first and moves through `platform.moveWindow`. Keys:
`ctrl+alt+arrows` on macOS (Rectangle uses them by default too),
`ctrl+alt+shift+arrows` on Windows, where `ctrl+alt+up/down` add cursors.

**No animation.** `setBounds` never animated; `unmaximize()` before a move did
(macOS's zoom animation, and a window filling its screen counts as maximized).
`platform.moveWindow` calls `setBounds(bounds, false)` without it on macOS, and
Cmd+K V opens a new preview directly in its half rather than moving it there.
What still animates: leaving full screen (macOS, cannot be skipped) and a new
window opening (no Electron API to turn it off).

**Not yet:** on Windows, closing the last window quits the app with no window
left to remember, so the last session does not come back there (to do with the
Windows port).

## Editor details

- **Auto-closing brackets** (`editor.autoClosingBrackets`): `()`, `[]`, `{}` and
  backticks, not quotes, which fight with apostrophes in prose.
- **Surrounding** (`editor.autoSurround`, `surround.ts`, Markdown only). Typing
  `*`, `_`, `~`, a backtick, `$`, `<`, a bracket or a quote with text selected puts
  it on both sides; the text stays selected, so `*` twice makes bold. An input
  handler at high precedence, ahead of closeBrackets (which surrounds with its own
  brackets only, and only when it is on). In code and front matter, brackets and
  quotes only. With several cursors, all ranges or none (one empty range: none).
- **Context menu.** `ContextMenuBuilder` (per OS) builds it from
  `webContents.on('context-menu')`. Passing the frame to `menu.popup` makes macOS
  add Writing Tools by itself, working on the selection. Spelling suggestions:
  `params.dictionarySuggestions` is always empty on macOS (Electron 44 and 45),
  so main asks the page (`spelling:suggestions`, answered by the preload with
  `webFrame.getWordSuggestions`).
- **Go to Heading** (Cmd+Shift+O). The headings from the syntax tree, in the command
  bar, indented (`QuickPickItem.indent`), the cursor's section highlighted
  (`active`). `revealPosition` opens folds and scrolls; before the editor is
  mounted, the scroll waits for it (`EditorController.applyAndScroll`).
- **Links.** Cmd+click (Ctrl+click on Windows; Alt+click adds cursors) follows the
  link under the mouse, underlined while the key is held (`links.ts`): inline,
  reference (to its definition), autolinks, bare URLs. "Open Link" does the same at
  the cursor. `#anchor` moves the cursor to that heading (same slugs as the
  preview); main does the rest (`link:open`): web links in the browser, Markdown,
  text, JSON and CSS files in Asta (at their `#anchor` heading, sent with the
  initial state to a window still loading), other files in their app, a missing
  file beeps. Other schemes (`javascript:`) go nowhere. Not yet: path and heading
  suggestions after `](`.
- **Images.** Pasted or dropped images are saved by main (`image:save`,
  `saveImage`) in `markdown.images.folder` (default `assets`, relative to the
  document), never overwriting (`name-1.png`); a screenshot gets a dated name. A
  drop becomes a paragraph of its own (`asParagraph`). A document never saved is
  asked to be saved first. Pasting a URL over a selection makes a link
  (CodeMirror's Markdown mode does it).
- **Typewriter and focus modes** (`editor.typewriterMode`, `editor.focusMode`,
  View menu). Typewriter: edits and keyboard moves add a centring
  `scrollIntoView` (a click does not), with 45vh of space above and below the
  text. Focus: lines outside the cursor's block (paragraph, heading, code block,
  table...) fade while the editor has focus (`--focus-mode-dim`). Both are
  `SettingToggle`s, like Word Wrap: the command flips the setting for the window
  until the setting itself changes.
- **Word count.** Prose only (`countProse`: no front matter, code, HTML tags, link
  destinations or list numbers), the selection's too ("5 of 30 words"), with
  characters and reading time (230 words a minute) in the tooltip and in the
  "Word Count" notice (`Notice`), for when the status bar is hidden. Elisions
  ("l'ete") count as one word, as in Word; French counters often make it two.
- **Rich text on Copy and Cut** (`markdown.copyRichText`, Markdown documents).
  The editor still does the copy (its text, the whole line when nothing is
  selected; Paste in Asta reads only the plain text); `RichCopy` adds
  `text/html` to the same event: it reads the selection in a DOM event
  observer, which runs before CodeMirror's copy handler (a cut removes the
  text), and adds the HTML as the event bubbles out of the editor. Rendered
  at once in the editor's page, with the preview's renderer, components and
  code highlighter, and the document's front matter for `{{ doc.* }}`.
  `copiedMarkdown` decides what to render: a run within one line renders
  inline (no `<p>`, to paste into a sentence); a copy that cuts a code block,
  table, HTML block or the front matter is widened to the whole block (the
  front matter left out); a copy inside one stays plain text. `RichHtml` keeps
  what Mail, Pages and Word keep: inline styles for code, quotes and tables,
  token colours of the light scheme (`richStyles.ts`, in step with
  `syntax-tokens.css`), box characters for task checkboxes, no classes,
  stylesheets or comments. Images from disk cannot be read in the page: the
  copy goes without them, then main reads them (`clipboard:readImage`) and
  writes the HTML with them embedded (`clipboard:addImages`), only if the
  clipboard still holds the copied text. "Copy as Markdown" runs a copy
  (`execCommand('copy')`) with the HTML turned off.
- **JSON and CSS documents.** The language comes from the file extension
  (`languageForPath`, shared with main: no preview outside Markdown). The context
  key `editorLangId` turns Markdown-only features off elsewhere. JSON uses the
  classic JSON mode (`@codemirror/legacy-modes`), because `@lezer/json` reads
  comments, which `settings.json` allows, as errors; that mode has no syntax
  tree, so JSON has no folding. CSS (`@codemirror/lang-css`) has both.

## The window's look

The title bar and status bar share one colour (`--chrome`) that also runs down both
sides in a thin strip (`--frame-inset`), so the page sits in the window as a card with
rounded corners and a hairline border (`.editor-host`, and `.preview-window__scroller`
in the preview; an export has no frame). With the status bar hidden, the strip closes
under the card (`data-status-bar` on `.workbench`), and the card's bottom corners,
next to the window's own, are concentric with them: the window's radius
(`--window-radius`, 16px on macOS 26) minus the strip. The bars no longer draw an edge
of their own when text scrolls under them: the card's border is the edge.

The status bar lines up with the text column (`--text-inset`: frame strip, card
border, the centring margin of `editor.maxWidth`, then `editor.padding`, as
`theme.ts` lays the text out), and so do the command bar's input and its list's
labels. The command bar's chevron sits in the left margin (`--chevron-left`), at
the same place open or closed. Its clickable items have no box, only a darker
colour on hover. The document's environment is centred in the bar, as the title is
above it (three grid columns, the sides equal). The status bar no longer names the
document's folder: the title bar's tooltip has the path.

**Accent colour.** `workbench.accentColor` (blue, purple, pink, red, orange, yellow,
green, graphite: macOS's accents, light and dark) sets `data-accent` on the root
(AppearanceController; the preview gets it from main with `--ui-scale`, in
`preview:appearance`, so its bars match the editor's at any `editor.fontSize`, and an
export keeps it). `--accent-soft` and `--selection` are mixed from `--accent`
(`color-mix`), so `--accent` alone in editor.css or preview.css gives any colour.

## User stylesheets

`editor.css` and `preview.css` sit next to `settings.json`, are created on first
launch with a guide to the available classes and variables, and reload live. Each
environment can add its own of each. All of the app's CSS is in the `app` cascade
layer and the user's sheets are unlayered, so user rules always win. In the preview,
component `<style>` blocks sit in a `components` layer between the two: a component
can restyle the built-in look, and `preview.css` can restyle a component. CodeMirror's
own parts (cursor, selection, find bar) are styled in `editor/theme.ts` from CSS
variables, so users restyle them by setting variables. Token classes (`tok-heading1`,
`tok-link`...) come from `shared/syntax/tokenClasses.ts` and are a public API: rename
with care. The preview's code blocks use them too, with the same `--syntax-*`
variables; a variable set in `editor.css` does not reach the preview, so a theme sets
it in both.

## Settings file

`settings.json` lives in the app data folder (macOS:
`~/Library/Application Support/Asta/`). It accepts comments, and changes apply as
soon as it is saved. Open it with ⌘, (it opens in Asta itself). An invalid value
falls back to its default and is reported in the terminal.

**Every setting is listed in it,** commented out with its default and its description
above, in sections (`settingsFileText.ts`, built from the schema). Uncommenting a line
(⌘/) and editing the value changes a setting; a line left commented keeps following
the default, even when a later version changes it (which a written-out value would
not). At launch, `addMissingSettings` adds any setting the file does not mention yet
(set or commented out), after the one before it in the list, and a comma after the
last value so uncommenting what follows stays valid. A file that sets nothing and
holds only commented-out settings (the short template of earlier versions) becomes the
full list. Environment `settings.json` files are not filled: they hold overrides.

**In the editor,** a settings file (the global one or an environment's,
`isSettingsFilePath`, from the data folder main sends in the initial state) gets
`settingsAssist`: completion of setting names, with the default value inserted and
selected (then its values, for an enum or a boolean), and of values after the colon;
a hover with the description, accepted values and default; and problems underlined
(syntax errors, unknown settings with a guess, invalid values, a key set twice). The
logic is in `shared/settings/settingsDocument.ts`, on `jsonc-parser`.

The app writes to it too, one key at a time (`SettingsService.setValue`), keeping the
rest of the file and its comments; a file with a syntax error is never written. A
commented-out setting is uncommented in place, and going back to the default
comments it out again (`writeSetting`), so it keeps its place and description.
Font size commands do this when only one document window is open. With several, they
set a per-window value instead (`WindowEnvironment.setWindowOverride`), the layer on
top of global and environment settings. It lasts until the window closes, or until
the same key changes in a settings file.

## The welcome tour

`resources/welcome/Welcome.md` is a tour of every feature, written to be read in
Asta with the preview open. "Help: Welcome" (`workbench.action.showWelcomePage`)
copies it, with the image it shows, into `welcome/` beside `settings.json`
(`WelcomeTour`) and opens the copy: the shipped file is inside the signed app, and
the tour asks to be edited. Each run starts from a fresh copy, unless the copy is
open already, which comes to the front as it is. Its links assume that place
(`../settings.json`). A new feature gets a section there.

## What the app remembers

`state.json`, next to `settings.json`, holds what the app remembers that is not a
setting: the user never edits it, so it is not watched. `AppStateStore` reads it at
launch, writes it after a short pause, and once more, synchronously, as the app
quits. It is typed with zod field by field, so a field that cannot be read starts
empty without losing the others.

- **The Open dialog** starts in the folder of the document in front, else in the
  folder of the last file picked in it.
- **Recent files** (`RecentFiles`): every file opened or saved, most recent first,
  50 at most. The OS is told too (Dock menu, File > Open Recent). Files that are
  gone are dropped when the list is read, or when opening one fails.
- **The last session** (`WindowSession`): when a quit starts, before any window
  closes, each saved document's window is recorded (file, normal bounds, pin), the
  front one last. The quit time is recorded once the quit can no longer be
  cancelled. At launch, if it is less than `window.restoreWindowsWithin` minutes
  old, those windows reopen, moved back onto a screen if theirs is gone
  (`fitOnScreen`). Files opened from Finder at launch open too, in front. A crash
  records no quit time, so nothing is restored after one.

**Open Recent File (Cmd+P).** The command bar lists the recent files (without
the window's own). Choosing one replaces the window's document
(`WindowManager.openInWindow`), unless it is open in another window, which comes
to the front instead. `DocumentWindow.replaceDocument` offers to save changes (the
close prompt), takes the new path, gives `WindowEnvironment` the new front matter
and folder, and sends `document:replaced` after the environment's own events. The
renderer (`Workbench.replaceDocument`) gives CodeMirror a new `EditorState` (no
undo history carries over), applies the editor options again (a new state's
compartments start as they were created), and resets the session, status and
environment. An open preview follows. The window keeps its place, size, pin and
its own font size.

## Tests

`npm test` runs Vitest on `src/**/*.test.ts`. Pure logic (parsers, resolvers, the
formatter, table editing, the diff) lives in `shared/` or in classes with no Electron
dependency, so it can be tested without launching the app.
