import { Commands } from '@shared/commands/commands'
import type { CommandBar } from '../commandBar/CommandBar'
import type { EditorController } from '../editor/EditorController'
import { quickFixesAt, type QuickFix } from '../editor/quickFix'
import type { Notice } from '../notice/Notice'
import type { CommandContribution, CommandRegistry } from './CommandRegistry'

/**
 * "Quick Fix..." (Cmd+.): the fixes of the diagnostics at the cursor, such as
 * "Create <Name>" on an unknown component, listed in the command bar. The same
 * fixes show as buttons when hovering an underline.
 */
export class QuickFixCommands implements CommandContribution {
  constructor(
    private readonly editor: EditorController,
    private readonly commandBar: CommandBar,
    private readonly notice: Notice
  ) {}

  register(commands: CommandRegistry): void {
    commands.register(Commands.quickFix.id, () => this.quickFix())
  }

  private async quickFix(): Promise<void> {
    const state = this.editor.state
    const fixes = quickFixesAt(state, state.selection.main.head)
    if (fixes.length === 0) {
      this.notice.show('No quick fixes at the cursor')
      return
    }
    const fix = await this.commandBar.pick<QuickFix>({
      placeholder: 'Quick fix',
      items: fixes.map((f) => ({ label: f.action.name, value: f }))
    })
    if (!fix) return
    this.editor.run((view) => {
      fix.action.apply(view, fix.from, fix.to)
      return true
    })
  }
}
