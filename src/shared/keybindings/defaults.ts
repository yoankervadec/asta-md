import { Commands, type CommandId } from '../commands/commands'

/**
 * A keybinding rule, in the same shape VS Code uses for its defaults and for
 * extensions: `key` applies everywhere unless a platform-specific key is given.
 * A user `keybindings.json` (later phase) uses the same shape, minus the platform keys.
 */
export interface KeybindingRule {
  readonly key: string
  readonly mac?: string
  readonly command: CommandId
  /** Context expression, e.g. "editorTextFocus && !inTable". Evaluated in a later phase. */
  readonly when?: string
}

/**
 * Default bindings, matching VS Code on each platform.
 * When several rules target one command, the first is the one shown in menus.
 */
export const DEFAULT_KEYBINDINGS: readonly KeybindingRule[] = [
  { key: 'ctrl+n', mac: 'cmd+n', command: Commands.newFile.id },
  { key: 'ctrl+o', mac: 'cmd+o', command: Commands.openFile.id },
  { key: 'ctrl+s', mac: 'cmd+s', command: Commands.save.id },
  { key: 'ctrl+shift+s', mac: 'cmd+shift+s', command: Commands.saveAs.id },
  { key: 'ctrl+w', mac: 'cmd+w', command: Commands.closeWindow.id },

  { key: 'ctrl+z', mac: 'cmd+z', command: Commands.undo.id },
  { key: 'ctrl+y', mac: 'cmd+shift+z', command: Commands.redo.id },
  { key: 'ctrl+a', mac: 'cmd+a', command: Commands.selectAll.id },

  { key: 'ctrl+shift+i', mac: 'alt+cmd+i', command: Commands.toggleDevTools.id },
  { key: 'ctrl+,', mac: 'cmd+,', command: Commands.openSettingsJson.id }
]
