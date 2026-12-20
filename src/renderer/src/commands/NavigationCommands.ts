import { Commands } from '@shared/commands/commands'
import type { CommandBar } from '../commandBar/CommandBar'
import type { EditorController } from '../editor/EditorController'
import type { LinkFollower } from '../editor/LinkFollower'
import { documentHeadings, headingAt } from '../editor/outline'
import { revealPosition } from '../editor/reveal'
import type { CommandContribution, CommandRegistry } from './CommandRegistry'

/**
 * Moving around the document.
 * - "Go to Heading...": the document's headings in the command bar, indented by
 *   level, with the section the cursor is in highlighted. Choosing one puts the
 *   cursor on it (opening any fold that hides it) and scrolls it near the top.
 * - "Open Link": follows the link the cursor is in, as Cmd+click does.
 */
export class NavigationCommands implements CommandContribution {
  constructor(
    private readonly editor: EditorController,
    private readonly commandBar: CommandBar,
    private readonly links: LinkFollower
  ) {}

  register(commands: CommandRegistry): void {
    commands.register(Commands.goToHeading.id, () => this.goToHeading())
    commands.register(Commands.openLink.id, () => this.links.openAtCursor())
  }

  private async goToHeading(): Promise<void> {
    const state = this.editor.state
    const headings = documentHeadings(state)
    const topLevel = Math.min(...headings.map((h) => h.level))
    const from = await this.commandBar.pick({
      placeholder: headings.length > 0 ? 'Go to heading' : 'No headings in this document',
      items: headings.map((h) => ({ label: h.text, indent: h.level - topLevel, value: h.from })),
      active: headingAt(headings, state.selection.main.head)
    })
    if (from === undefined) return
    // The document may have changed while the bar was open (another window's edit
    // cannot happen, but a reload from disk can): stay inside it.
    revealPosition(this.editor, Math.min(from, this.editor.document.length), 'top')
  }
}
