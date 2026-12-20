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
                   table/ (MarkdownTable model, TableEditor for Tab/Enter editing)
    text/          TextDiff (text -> minimal edits), displayWidth
    events/        Emitter<T>, Disposable
  main/       Node side: windows, files, menus, settings file
    app/           AstaApp: composition root and app lifecycle
    windows/       DocumentWindow (one per file), WindowManager
    commands/      CommandService + command contributions (File, Window, Settings)
    menu/          MenuBuilder (abstract) + Mac / Windows subclasses
    platform/      Platform interface + Mac / Windows implementations
    ipc/           IpcRouter (renderer -> main), RendererConnection (main -> renderer)
    documents/     TextFileService (atomic writes)
    files/         WatchedTextFile (user files created from a template, reloaded live)
    settings/      SettingsService (settings.json)
    styles/        UserStyleService (editor.css), templates
  preload/    Exposes the typed bridge as `window.asta`; generic, rarely changes
  renderer/   The page: CodeMirror editor and React UI
    app/           Workbench: composition root for one window
    commands/      CommandRegistry + command contributions (Document, Editor, Format)
    document/      DocumentSession: name, path, dirty state
    editor/        EditorController (owns CodeMirror), extensions, theme, highlighting,
                   folding, EditorOptions (runtime options), custom editing commands,
                   tableCommands (finds the table at the cursor, applies TableEditor)
    format/        DocumentFormatter (applies the formatter as one undoable edit)
    keybindings/   KeybindingService (rules -> CodeMirror keymap), ContextKeyService
    settings/      SettingsStore, AppearanceController (settings -> CSS variables),
                   UserStyleController (injects editor.css)
    styles/        App CSS, all inside the `app` cascade layer
    window/        WindowStateStore (always on top...)
    base/          Store<T> + useStore(): how services feed React
    ui/            React components (thin: they read stores and run commands)
```

## Principles

- **Composition roots.** `AstaApp` (main) and `Workbench` (renderer) create every
  service and pass dependencies in through constructors. No other class creates
  services or reaches for globals.
- **Everything is a command.** Menus, keybindings and the future palette only refer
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

### Add a setting

1. Add one line to `settingsSchema` in `shared/settings/schema.ts`, with a default and
   a description.
2. Read it where needed: `settings.settings['x.y']` in main, `useStore(workbench.settings)`
   or `workbench.settings.current` in the renderer. Visual settings: map it to a CSS
   variable in `AppearanceController`.

### Add a keybinding, or a condition on one

Add a rule to `shared/keybindings/defaults.ts`. To limit it, give it a `when` clause
using context keys (`editorHasSelection`, `editorHasMultipleSelections`,
`editorTextFocus`). New context key: `contextKeys.register('name', () => value)` in the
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

## User stylesheet

`editor.css` sits next to `settings.json`, is created on first launch with a guide to
the available classes and variables, and reloads live. All of the app's CSS is in the
`app` cascade layer and `editor.css` is unlayered, so user rules always win. CodeMirror's
own parts (cursor, selection, find bar) are styled in `editor/theme.ts` from CSS
variables, so users restyle them by setting variables. Token classes (`tok-heading1`,
`tok-link`...) come from `editor/highlighting.ts` and are a public API: rename with care.

## Settings file

`settings.json` lives in the app data folder (macOS:
`~/Library/Application Support/asta-md/`). It is created on first launch, accepts
comments, and changes apply as soon as it is saved. Open it with ⌘, (it opens in Asta
itself). An invalid value falls back to its default and is reported in the terminal.

## Tests

`npm test` runs Vitest on `src/**/*.test.ts`. Pure logic (parsers, resolvers, the
formatter, table editing, the diff) lives in `shared/` or in classes with no Electron
dependency, so it can be tested without launching the app.
