import {
  copyLineDown,
  copyLineUp,
  deleteLine,
  indentLess,
  indentMore,
  insertBlankLine,
  moveLineDown,
  moveLineUp,
  redo,
  selectAll,
  simplifySelection,
  undo
} from '@codemirror/commands'
import { foldAll, unfoldAll, unfoldCode } from '@codemirror/language'
import { findNext, findPrevious, openSearchPanel, selectNextOccurrence } from '@codemirror/search'
import type { Command } from '@codemirror/view'
import { Commands, type CommandKey } from '@shared/commands/commands'
import type { RichCopy } from '../clipboard/RichCopy'
import {
  addCursorVertically,
  expandLineSelection,
  indentOrInsertTab,
  insertLineAbove,
  openReplacePanel,
  selectAllOccurrences,
  toggleCommentInside
} from '../editor/editingCommands'
import type { EditorController } from '../editor/EditorController'
import { foldEnclosing, foldHeadingLevel } from '../editor/folding'
import type { EditorOptions } from '../editor/EditorOptions'
import { listIndent, listOutdent } from '../editor/listCommands'
import { tableNewRow, tableNextCell, tablePreviousCell } from '../editor/tableCommands'
import type { CommandContribution, CommandRegistry } from './CommandRegistry'

/**
 * Editor commands, as a table: command (from the shared catalog) -> CodeMirror
 * command. Adding an editor command is one line here plus its catalog entry.
 */
const EDITOR_COMMANDS: Partial<Record<CommandKey, Command>> = {
  undo,
  redo,
  selectAll,
  find: openSearchPanel,
  replace: openReplacePanel,
  findNext,
  findPrevious,

  deleteLines: deleteLine,
  moveLinesUp: moveLineUp,
  moveLinesDown: moveLineDown,
  copyLinesUp: copyLineUp,
  copyLinesDown: copyLineDown,
  insertLineAfter: insertBlankLine,
  insertLineBefore: insertLineAbove,
  indentLines: indentMore,
  outdentLines: indentLess,
  tab: indentOrInsertTab,
  outdent: indentLess,
  commentLine: toggleCommentInside,

  expandLineSelection,
  addSelectionToNextFindMatch: selectNextOccurrence,
  selectHighlights: selectAllOccurrences,
  insertCursorAbove: addCursorVertically(false),
  insertCursorBelow: addCursorVertically(true),
  removeSecondaryCursors: simplifySelection,

  fold: foldEnclosing,
  unfold: unfoldCode,
  foldAll,
  unfoldAll,
  foldLevel1: foldHeadingLevel(1),
  foldLevel2: foldHeadingLevel(2),
  foldLevel3: foldHeadingLevel(3),
  foldLevel4: foldHeadingLevel(4),
  foldLevel5: foldHeadingLevel(5),
  foldLevel6: foldHeadingLevel(6),

  tableNextCell,
  tablePreviousCell,
  tableNewRow,

  listIndent,
  listOutdent
}

export class EditorCommands implements CommandContribution {
  constructor(
    private readonly editor: EditorController,
    private readonly options: EditorOptions,
    private readonly richCopy: RichCopy
  ) {}

  register(commands: CommandRegistry): void {
    for (const [key, command] of Object.entries(EDITOR_COMMANDS)) {
      commands.register(Commands[key as CommandKey].id, () => this.editor.run(command))
    }
    commands.register(Commands.toggleWordWrap.id, () => this.options.wordWrap.toggle())
    commands.register(Commands.toggleTypewriterMode.id, () => this.options.typewriter.toggle())
    commands.register(Commands.toggleFocusMode.id, () => this.options.focus.toggle())
    commands.register(Commands.copyAsMarkdown.id, () => this.richCopy.copyAsMarkdown())
  }
}
