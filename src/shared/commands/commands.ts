/**
 * The catalog of every command the app knows about.
 *
 * A command is the unit of "a thing the user can do". Menus, keybindings and (later)
 * the command palette all refer to commands by id; the code that actually runs lives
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
  save: { id: 'workbench.action.files.save', title: 'Save', category: 'File' },
  saveAs: { id: 'workbench.action.files.saveAs', title: 'Save As...', category: 'File' },
  closeWindow: { id: 'workbench.action.closeWindow', title: 'Close Window', category: 'File' },

  // Edit
  undo: { id: 'undo', title: 'Undo', category: 'Edit' },
  redo: { id: 'redo', title: 'Redo', category: 'Edit' },
  selectAll: { id: 'editor.action.selectAll', title: 'Select All', category: 'Edit' },

  // View / window
  toggleAlwaysOnTop: {
    id: 'asta.window.toggleAlwaysOnTop',
    title: 'Always on Top',
    category: 'View'
  },
  toggleDevTools: {
    id: 'workbench.action.toggleDevTools',
    title: 'Toggle Developer Tools',
    category: 'Developer'
  },

  // Preferences
  openSettingsJson: {
    id: 'workbench.action.openSettingsJson',
    title: 'Settings...',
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

export function isCommandId(value: unknown): value is CommandId {
  return typeof value === 'string' && byId.has(value)
}
