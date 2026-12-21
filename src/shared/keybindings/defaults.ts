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
  /** Context expression, e.g. "editorHasSelection && !inTable". See WhenExpression. */
  readonly when?: string
}

/**
 * Default bindings, matching VS Code on each platform.
 *
 * When several rules target one command, the first is the one shown in menus.
 * When several rules use the same key, the LAST one whose `when` matches wins
 * (VS Code's rule), so user rules appended later override these.
 *
 * Plain cursor movement and deletion (arrows, Option/Cmd+arrows, Option+Backspace...)
 * are not listed: CodeMirror's standard keymap already does what macOS and VS Code do.
 */
/** Tables and lists are Markdown's: in JSON or CSS, their keys keep their usual meaning. */
const MARKDOWN = 'editorLangId == markdown'

export const DEFAULT_KEYBINDINGS: readonly KeybindingRule[] = [
  // File
  { key: 'ctrl+n', mac: 'cmd+n', command: Commands.newFile.id },
  { key: 'ctrl+o', mac: 'cmd+o', command: Commands.openFile.id },
  { key: 'ctrl+p', mac: 'cmd+p', command: Commands.quickOpen.id },
  { key: 'ctrl+s', mac: 'cmd+s', command: Commands.save.id },
  { key: 'ctrl+shift+s', mac: 'cmd+shift+s', command: Commands.saveAs.id },
  { key: 'shift+alt+r', mac: 'alt+cmd+r', command: Commands.revealFileInOS.id },
  { key: 'ctrl+w', mac: 'cmd+w', command: Commands.closeWindow.id },

  // Edit
  { key: 'ctrl+z', mac: 'cmd+z', command: Commands.undo.id },
  { key: 'ctrl+y', mac: 'cmd+shift+z', command: Commands.redo.id },
  { key: 'ctrl+shift+z', command: Commands.redo.id },
  { key: 'ctrl+a', mac: 'cmd+a', command: Commands.selectAll.id },
  { key: 'ctrl+f', mac: 'cmd+f', command: Commands.find.id },
  { key: 'ctrl+h', mac: 'alt+cmd+f', command: Commands.replace.id },
  { key: 'f3', mac: 'cmd+g', command: Commands.findNext.id },
  { key: 'shift+f3', mac: 'cmd+shift+g', command: Commands.findPrevious.id },

  { key: 'ctrl+.', mac: 'cmd+.', command: Commands.quickFix.id },

  // Lines
  { key: 'ctrl+shift+k', mac: 'cmd+shift+k', command: Commands.deleteLines.id },
  { key: 'alt+up', command: Commands.moveLinesUp.id },
  { key: 'alt+down', command: Commands.moveLinesDown.id },
  { key: 'shift+alt+up', command: Commands.copyLinesUp.id },
  { key: 'shift+alt+down', command: Commands.copyLinesDown.id },
  { key: 'ctrl+enter', mac: 'cmd+enter', command: Commands.insertLineAfter.id },
  { key: 'ctrl+shift+enter', mac: 'cmd+shift+enter', command: Commands.insertLineBefore.id },
  { key: 'ctrl+]', mac: 'cmd+]', command: Commands.indentLines.id },
  { key: 'ctrl+[', mac: 'cmd+[', command: Commands.outdentLines.id },
  { key: 'tab', command: Commands.tab.id },
  { key: 'shift+tab', command: Commands.outdent.id },
  { key: 'ctrl+/', mac: 'cmd+/', command: Commands.commentLine.id },

  // Format
  { key: 'shift+alt+f', command: Commands.formatDocument.id },

  // Tables: listed after Tab/Shift+Tab so they are tried first. Outside a table
  // they decline the key, which then indents, outdents or inserts a newline.
  { key: 'tab', command: Commands.tableNextCell.id, when: MARKDOWN },
  { key: 'shift+tab', command: Commands.tablePreviousCell.id, when: MARKDOWN },
  { key: 'enter', command: Commands.tableNewRow.id, when: MARKDOWN },

  // Lists: at the start of a list item (in its marker or right after it), Tab and
  // Shift+Tab nest and unnest the item. Elsewhere they decline the key.
  { key: 'tab', command: Commands.listIndent.id, when: MARKDOWN },
  { key: 'shift+tab', command: Commands.listOutdent.id, when: MARKDOWN },

  // Selection and cursors
  { key: 'ctrl+l', mac: 'cmd+l', command: Commands.expandLineSelection.id },
  { key: 'ctrl+d', mac: 'cmd+d', command: Commands.addSelectionToNextFindMatch.id },
  { key: 'ctrl+shift+l', mac: 'cmd+shift+l', command: Commands.selectHighlights.id },
  { key: 'ctrl+alt+up', mac: 'alt+cmd+up', command: Commands.insertCursorAbove.id },
  { key: 'ctrl+alt+down', mac: 'alt+cmd+down', command: Commands.insertCursorBelow.id },
  {
    key: 'escape',
    command: Commands.removeSecondaryCursors.id,
    when: 'editorHasMultipleSelections'
  },

  // Folding
  { key: 'ctrl+shift+[', mac: 'alt+cmd+[', command: Commands.fold.id },
  { key: 'ctrl+shift+]', mac: 'alt+cmd+]', command: Commands.unfold.id },
  { key: 'ctrl+k ctrl+0', mac: 'cmd+k cmd+0', command: Commands.foldAll.id },
  { key: 'ctrl+k ctrl+j', mac: 'cmd+k cmd+j', command: Commands.unfoldAll.id },
  { key: 'ctrl+k ctrl+1', mac: 'cmd+k cmd+1', command: Commands.foldLevel1.id },
  { key: 'ctrl+k ctrl+2', mac: 'cmd+k cmd+2', command: Commands.foldLevel2.id },
  { key: 'ctrl+k ctrl+3', mac: 'cmd+k cmd+3', command: Commands.foldLevel3.id },
  { key: 'ctrl+k ctrl+4', mac: 'cmd+k cmd+4', command: Commands.foldLevel4.id },
  { key: 'ctrl+k ctrl+5', mac: 'cmd+k cmd+5', command: Commands.foldLevel5.id },
  { key: 'ctrl+k ctrl+6', mac: 'cmd+k cmd+6', command: Commands.foldLevel6.id },

  // View
  { key: 'ctrl+shift+p', mac: 'cmd+shift+p', command: Commands.showCommands.id },
  { key: 'ctrl+shift+o', mac: 'cmd+shift+o', command: Commands.goToHeading.id },
  // VS Code's Go to Definition: what a tag's name stands for is its component's file.
  { key: 'f12', command: Commands.goToComponent.id, when: MARKDOWN },
  { key: 'f1', command: Commands.showCommands.id },
  { key: 'ctrl+k ctrl+r', mac: 'cmd+k cmd+r', command: Commands.showKeyboardShortcuts.id },
  { key: 'alt+z', command: Commands.toggleWordWrap.id },
  { key: 'ctrl+shift+i', mac: 'alt+cmd+i', command: Commands.toggleDevTools.id },
  { key: 'ctrl+shift+v', mac: 'cmd+shift+v', command: Commands.showPreview.id },
  { key: 'ctrl+k v', mac: 'cmd+k v', command: Commands.showPreviewToSide.id },
  { key: 'ctrl+=', mac: 'cmd+=', command: Commands.fontZoomIn.id },
  { key: 'ctrl+-', mac: 'cmd+-', command: Commands.fontZoomOut.id },
  { key: 'ctrl+0', mac: 'cmd+0', command: Commands.fontZoomReset.id },

  // Window. Ctrl+Cmd is where macOS puts window actions (Ctrl+Cmd+F: full screen).
  { key: 'ctrl+alt+t', mac: 'ctrl+cmd+t', command: Commands.toggleAlwaysOnTop.id },
  // Presets on the arrows: Ctrl+Option on macOS (free there, though Rectangle
  // takes them by default); Ctrl+Alt+Shift elsewhere, as Ctrl+Alt+Up/Down add cursors.
  { key: 'ctrl+alt+shift+left', mac: 'ctrl+alt+left', command: Commands.moveWindowLeftThird.id },
  { key: 'ctrl+alt+shift+right', mac: 'ctrl+alt+right', command: Commands.moveWindowRightThird.id },
  { key: 'ctrl+alt+shift+up', mac: 'ctrl+alt+up', command: Commands.moveWindowFullHeight.id },
  { key: 'ctrl+alt+shift+down', mac: 'ctrl+alt+down', command: Commands.moveWindowFullWidth.id },

  // Preferences
  { key: 'ctrl+,', mac: 'cmd+,', command: Commands.openSettingsJson.id }
]
