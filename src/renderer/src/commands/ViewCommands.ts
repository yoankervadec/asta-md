import { Commands } from '@shared/commands/commands'
import type { WorkbenchLayout } from '../app/WorkbenchLayout'
import type { CommandBar } from '../commandBar/CommandBar'
import type { EditorStatus } from '../editor/EditorStatus'
import { describeCount } from '../editor/wordCount'
import type { Notice } from '../notice/Notice'
import type { ShortcutSheet } from '../shortcuts/ShortcutSheet'
import type { CommandContribution, CommandRegistry } from './CommandRegistry'

export class ViewCommands implements CommandContribution {
  constructor(
    private readonly commandBar: CommandBar,
    private readonly layout: WorkbenchLayout,
    private readonly shortcutSheet: ShortcutSheet,
    private readonly status: EditorStatus,
    private readonly notice: Notice
  ) {}

  register(commands: CommandRegistry): void {
    commands.register(Commands.showCommands.id, () => this.commandBar.toggle())
    commands.register(Commands.toggleStatusBar.id, () => this.layout.toggleStatusBar())
    commands.register(Commands.showKeyboardShortcuts.id, () => this.shortcutSheet.toggle())
    commands.register(Commands.showWordCount.id, () => this.showWordCount())
  }

  /** The document's count, and the selection's when there is one, in a notice. */
  private showWordCount(): void {
    const { words, characters, selection } = this.status.current
    const document = describeCount({ words, characters })
    this.notice.show(selection ? `Selection: ${describeCount(selection)}` : document)
  }
}
