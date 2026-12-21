import type { OperatingSystem } from '../keybindings/KeySequence'

/**
 * The catalog of every command the app knows about.
 *
 * A command is the unit of "a thing the user can do". Menus, keybindings and (later)
 * the command bar all refer to commands by id; the code that actually runs lives
 * in a handler registered either in the main process or in the renderer. Adding a
 * feature means: add a descriptor here, register a handler, optionally bind a key in
 * `keybindings/defaults.ts`.
 *
 * Ids reuse VS Code's ids wherever an equivalent exists, so bindings copied from a
 * VS Code `keybindings.json` keep working. App-specific commands use the `asta.` prefix.
 */
export interface CommandDescriptor {
  readonly id: string
  /** Short label, as shown in menus. */
  readonly title: string
  /** Group shown before the title in the palette: "File: Save". */
  readonly category: string
  /** False for commands that only make sense from a key (Tab in a table...). */
  readonly palette?: false
  /** The title on an OS that names the thing differently ("Reveal in Finder"). */
  readonly titles?: Partial<Record<OperatingSystem, string>>
}

function defineCommands<const T extends Record<string, CommandDescriptor>>(commands: T): T {
  return commands
}

export const Commands = defineCommands({
  // File
  newFile: {
    id: 'workbench.action.files.newUntitledFile',
    title: 'New File',
    category: 'File'
  },
  openFile: { id: 'workbench.action.files.openFile', title: 'Open...', category: 'File' },
  quickOpen: {
    id: 'workbench.action.quickOpen',
    title: 'Open Recent File...',
    category: 'File'
  },
  save: { id: 'workbench.action.files.save', title: 'Save', category: 'File' },
  saveAs: { id: 'workbench.action.files.saveAs', title: 'Save As...', category: 'File' },
  exportHtml: { id: 'asta.file.exportHtml', title: 'Export as HTML...', category: 'File' },
  exportPdf: { id: 'asta.file.exportPdf', title: 'Export as PDF...', category: 'File' },
  revealFileInOS: {
    id: 'revealFileInOS',
    title: 'Open Containing Folder',
    titles: { mac: 'Reveal in Finder', windows: 'Reveal in File Explorer' },
    category: 'File'
  },
  closeWindow: { id: 'workbench.action.closeWindow', title: 'Close Window', category: 'File' },

  // Edit
  undo: { id: 'undo', title: 'Undo', category: 'Edit' },
  redo: { id: 'redo', title: 'Redo', category: 'Edit' },
  selectAll: { id: 'editor.action.selectAll', title: 'Select All', category: 'Edit' },
  // Copy puts rich text beside the Markdown (markdown.copyRichText); this, the Markdown alone.
  copyAsMarkdown: { id: 'asta.edit.copyAsMarkdown', title: 'Copy as Markdown', category: 'Edit' },
  find: { id: 'actions.find', title: 'Find', category: 'Edit' },
  replace: { id: 'editor.action.startFindReplaceAction', title: 'Replace', category: 'Edit' },
  findNext: { id: 'editor.action.nextMatchFindAction', title: 'Find Next', category: 'Edit' },
  findPrevious: {
    id: 'editor.action.previousMatchFindAction',
    title: 'Find Previous',
    category: 'Edit'
  },

  // Fixes offered by diagnostics, such as "Create <Name>" on an unknown component.
  quickFix: { id: 'editor.action.quickFix', title: 'Quick Fix...', category: 'Edit' },

  // Lines
  deleteLines: { id: 'editor.action.deleteLines', title: 'Delete Line', category: 'Edit' },
  moveLinesUp: { id: 'editor.action.moveLinesUpAction', title: 'Move Line Up', category: 'Edit' },
  moveLinesDown: {
    id: 'editor.action.moveLinesDownAction',
    title: 'Move Line Down',
    category: 'Edit'
  },
  copyLinesUp: { id: 'editor.action.copyLinesUpAction', title: 'Copy Line Up', category: 'Edit' },
  copyLinesDown: {
    id: 'editor.action.copyLinesDownAction',
    title: 'Copy Line Down',
    category: 'Edit'
  },
  insertLineAfter: {
    id: 'editor.action.insertLineAfter',
    title: 'Insert Line Below',
    category: 'Edit'
  },
  insertLineBefore: {
    id: 'editor.action.insertLineBefore',
    title: 'Insert Line Above',
    category: 'Edit'
  },
  indentLines: { id: 'editor.action.indentLines', title: 'Indent Line', category: 'Edit' },
  outdentLines: { id: 'editor.action.outdentLines', title: 'Outdent Line', category: 'Edit' },
  tab: { id: 'tab', title: 'Indent or Insert Tab', category: 'Edit', palette: false },
  outdent: { id: 'outdent', title: 'Outdent', category: 'Edit', palette: false },
  commentLine: { id: 'editor.action.commentLine', title: 'Toggle Comment', category: 'Edit' },

  // Format
  formatDocument: {
    id: 'editor.action.formatDocument',
    title: 'Format Document',
    category: 'Format'
  },

  // Tables. Outside a table they do nothing and let the key through.
  tableNextCell: {
    id: 'asta.table.nextCell',
    title: 'Next Cell',
    category: 'Table',
    palette: false
  },
  tablePreviousCell: {
    id: 'asta.table.previousCell',
    title: 'Previous Cell',
    category: 'Table',
    palette: false
  },
  tableNewRow: { id: 'asta.table.newRow', title: 'New Row', category: 'Table', palette: false },

  // Lists. Away from the start of a list item they do nothing and let the key through.
  listIndent: {
    id: 'asta.list.indent',
    title: 'Indent List Item',
    category: 'List',
    palette: false
  },
  listOutdent: {
    id: 'asta.list.outdent',
    title: 'Outdent List Item',
    category: 'List',
    palette: false
  },

  // Selection and cursors
  expandLineSelection: {
    id: 'expandLineSelection',
    title: 'Expand Line Selection',
    category: 'Selection'
  },
  addSelectionToNextFindMatch: {
    id: 'editor.action.addSelectionToNextFindMatch',
    title: 'Add Next Occurrence',
    category: 'Selection'
  },
  selectHighlights: {
    id: 'editor.action.selectHighlights',
    title: 'Select All Occurrences',
    category: 'Selection'
  },
  insertCursorAbove: {
    id: 'editor.action.insertCursorAbove',
    title: 'Add Cursor Above',
    category: 'Selection'
  },
  insertCursorBelow: {
    id: 'editor.action.insertCursorBelow',
    title: 'Add Cursor Below',
    category: 'Selection'
  },
  removeSecondaryCursors: {
    id: 'removeSecondaryCursors',
    title: 'Remove Secondary Cursors',
    category: 'Selection',
    palette: false
  },

  // Go
  goToHeading: {
    id: 'workbench.action.gotoSymbol',
    title: 'Go to Heading...',
    category: 'Go'
  },
  openLink: {
    id: 'editor.action.openLink',
    title: 'Open Link',
    category: 'Go'
  },

  // Folding
  fold: { id: 'editor.fold', title: 'Fold', category: 'View' },
  unfold: { id: 'editor.unfold', title: 'Unfold', category: 'View' },
  foldAll: { id: 'editor.foldAll', title: 'Fold All', category: 'View' },
  unfoldAll: { id: 'editor.unfoldAll', title: 'Unfold All', category: 'View' },
  foldLevel1: { id: 'editor.foldLevel1', title: 'Fold Level 1', category: 'View' },
  foldLevel2: { id: 'editor.foldLevel2', title: 'Fold Level 2', category: 'View' },
  foldLevel3: { id: 'editor.foldLevel3', title: 'Fold Level 3', category: 'View' },
  foldLevel4: { id: 'editor.foldLevel4', title: 'Fold Level 4', category: 'View' },
  foldLevel5: { id: 'editor.foldLevel5', title: 'Fold Level 5', category: 'View' },
  foldLevel6: { id: 'editor.foldLevel6', title: 'Fold Level 6', category: 'View' },

  // View / window
  showCommands: {
    id: 'workbench.action.showCommands',
    title: 'Command Bar',
    category: 'View',
    palette: false
  },
  showPreview: {
    id: 'markdown.showPreview',
    title: 'Open Preview',
    category: 'View'
  },
  showPreviewToSide: {
    id: 'markdown.showPreviewToSide',
    title: 'Open Preview to the Side',
    category: 'View'
  },
  toggleWordWrap: {
    id: 'editor.action.toggleWordWrap',
    title: 'Word Wrap',
    category: 'View'
  },
  toggleTypewriterMode: {
    id: 'asta.view.toggleTypewriterMode',
    title: 'Typewriter Mode',
    category: 'View'
  },
  toggleFocusMode: {
    id: 'asta.view.toggleFocusMode',
    title: 'Focus Mode',
    category: 'View'
  },
  fontZoomIn: {
    id: 'editor.action.fontZoomIn',
    title: 'Increase Font Size',
    category: 'View'
  },
  fontZoomOut: {
    id: 'editor.action.fontZoomOut',
    title: 'Decrease Font Size',
    category: 'View'
  },
  fontZoomReset: {
    id: 'editor.action.fontZoomReset',
    title: 'Reset Font Size',
    category: 'View'
  },
  toggleAlwaysOnTop: {
    id: 'asta.window.toggleAlwaysOnTop',
    title: 'Always on Top',
    category: 'View'
  },
  // Window presets: the focused window only (a document, or its preview).
  moveWindowLeftThird: {
    id: 'asta.window.moveToLeftThird',
    title: 'Left Third',
    category: 'Window'
  },
  moveWindowRightThird: {
    id: 'asta.window.moveToRightThird',
    title: 'Right Third',
    category: 'Window'
  },
  moveWindowFullHeight: {
    id: 'asta.window.fullHeight',
    title: 'Full Height',
    category: 'Window'
  },
  moveWindowFullWidth: {
    id: 'asta.window.fullWidth',
    title: 'Full Width',
    category: 'Window'
  },
  showWordCount: {
    id: 'asta.view.showWordCount',
    title: 'Word Count',
    category: 'View'
  },
  toggleStatusBar: {
    id: 'workbench.action.toggleStatusbarVisibility',
    title: 'Status Bar',
    category: 'View'
  },
  showWelcome: {
    id: 'workbench.action.showWelcomePage',
    title: 'Welcome',
    category: 'Help'
  },
  checkForUpdates: {
    id: 'update.checkForUpdate',
    title: 'Check for Updates...',
    category: 'Help'
  },
  showKeyboardShortcuts: {
    id: 'workbench.action.keybindingsReference',
    title: 'Keyboard Shortcuts',
    category: 'Help'
  },
  reloadWindow: {
    id: 'workbench.action.reloadWindow',
    title: 'Reload Window',
    category: 'Developer'
  },
  toggleDevTools: {
    id: 'workbench.action.toggleDevTools',
    title: 'Toggle Developer Tools',
    category: 'Developer'
  },

  // Environments
  changeEnvironment: {
    id: 'asta.environment.change',
    title: 'Change Environment...',
    category: 'Environment'
  },
  setFolderEnvironment: {
    id: 'asta.environment.setFolderDefault',
    title: 'Set Folder Environment...',
    category: 'Environment'
  },
  openEnvironmentSettings: {
    id: 'asta.environment.openSettings',
    title: 'Open Environment Settings',
    category: 'Environment'
  },
  openEnvironmentStylesheet: {
    id: 'asta.environment.openStylesheet',
    title: 'Open Environment Stylesheet',
    category: 'Environment'
  },
  openEnvironmentPreviewStylesheet: {
    id: 'asta.environment.openPreviewStylesheet',
    title: 'Open Environment Preview Stylesheet',
    category: 'Environment'
  },
  revealEnvironmentsFolder: {
    id: 'asta.environment.revealFolder',
    title: 'Show Environments Folder',
    category: 'Environment'
  },

  // Components
  newComponent: {
    id: 'asta.components.new',
    title: 'New Component...',
    category: 'Component'
  },
  goToComponent: {
    id: 'asta.components.goTo',
    title: 'Go to Component...',
    category: 'Component'
  },
  revealComponentsFolder: {
    id: 'asta.components.revealFolder',
    title: 'Show Components Folder',
    category: 'Component'
  },

  // Preferences
  openSettingsJson: {
    id: 'workbench.action.openSettingsJson',
    title: 'Settings...',
    category: 'Preferences'
  },
  openEditorStylesheet: {
    id: 'asta.preferences.openEditorStylesheet',
    title: 'Editor Stylesheet...',
    category: 'Preferences'
  },
  openPreviewStylesheet: {
    id: 'asta.preferences.openPreviewStylesheet',
    title: 'Preview Stylesheet...',
    category: 'Preferences'
  }
})

export type CommandKey = keyof typeof Commands
export type CommandId = (typeof Commands)[CommandKey]['id']

export const ALL_COMMANDS: readonly CommandDescriptor[] = Object.values(Commands)

const byId = new Map<string, CommandDescriptor>(ALL_COMMANDS.map((c) => [c.id, c]))

export function describeCommand(id: CommandId): CommandDescriptor {
  // Every CommandId comes from the catalog above, so the lookup cannot miss.
  return byId.get(id) as CommandDescriptor
}

/** The command's title as `os` words it. */
export function commandTitle(command: CommandDescriptor, os: OperatingSystem): string {
  return command.titles?.[os] ?? command.title
}

export function isCommandId(value: unknown): value is CommandId {
  return typeof value === 'string' && byId.has(value)
}
