# Architecture

Asta is an Electron app with three processes, plus a folder of code they share.

```
src/
  shared/     Pure TypeScript used by every process (no Node, no DOM)
    commands/      Catalog of every command (ids, titles)
    keybindings/   Key string parsing, default bindings (VS Code format)
    settings/      Settings schema (zod) and validation
    ipc/           The typed contract for every message between processes
    events/        Emitter<T>, Disposable
  main/       Node side: windows, files, menus, settings file
    app/           AstaApp: composition root and app lifecycle
    windows/       DocumentWindow (one per file), WindowManager
    commands/      CommandService + command contributions (File, Window, Settings)
    menu/          MenuBuilder (abstract) + Mac / Windows subclasses
    platform/      Platform interface + Mac / Windows implementations
    ipc/           IpcRouter (renderer -> main), RendererConnection (main -> renderer)
    documents/     TextFileService (atomic writes)
    settings/      SettingsService (settings.json, live reload)
  preload/    Exposes the typed bridge as `window.asta`; generic, rarely changes
  renderer/   The page: CodeMirror editor and React UI
    app/           Workbench: composition root for one window
    commands/      CommandRegistry + command contributions (Document, Editor)
    document/      DocumentSession: name, path, dirty state
    editor/        EditorController (owns CodeMirror), base extensions
    settings/      SettingsStore, AppearanceController (settings -> CSS variables)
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
- **Shortcuts are defined once**, in `shared/keybindings/defaults.ts`. For now the
  native menu handles them (it shows them and routes them as commands); CodeMirror's
  own keymap only gets editing keys that have no menu item.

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

### Add a message between processes

1. Add a line to `MainApi`, `RendererApi` or `RendererEvents` in
   `shared/ipc/contract.ts`.
2. Implement it: `router.handle(...)` in `AstaApp.registerIpc` for `MainApi`;
   `bridge.handle(...)` / `bridge.on(...)` in the renderer for the other two.
   The preload never needs to change.

### Support another OS

Write a `Platform` implementation and a `MenuBuilder` subclass, and return them from
`main/platform/createPlatform.ts`.

## Key flows

**Save (⌘S).** The menu runs `workbench.action.files.save` in main. Main has no handler,
so it forwards the command to the focused window's renderer. `DocumentSession` takes a
snapshot (text + revision number) and sends it to main. `DocumentWindow.save` asks for
a path if needed, writes atomically, and emits `document:saved` with the revision. The
renderer marks exactly that text as saved, so anything typed during the save stays
"Edited".

**Close with unsaved changes.** `DocumentWindow` blocks the close and shows the
Save / Don't Save / Cancel sheet. To save, it asks the renderer for a snapshot
(`document:getSnapshot`), saves, then closes. If this happens during Quit, `AstaApp`
resumes the quit once the window is dealt with, or abandons it on Cancel.

## Settings file

`settings.json` lives in the app data folder (macOS:
`~/Library/Application Support/asta-md/`). It is created on first launch, accepts
comments, and changes apply as soon as it is saved. Open it with ⌘, (it opens in Asta
itself). An invalid value falls back to its default and is reported in the terminal.

## Tests

`npm test` runs Vitest on `src/**/*.test.ts`. Pure logic (parsers, resolvers, and later
the formatter) lives in `shared/` or in classes with no Electron dependency, so it
can be tested without launching the app.
