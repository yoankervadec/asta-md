import { Commands } from '@shared/commands/commands'
import type { CommandContribution, CommandService } from './CommandService'

export class PreviewCommands implements CommandContribution {
  register(commands: CommandService): void {
    // One shortcut goes back and forth: from the document it opens (or shows)
    // the preview; from the preview it returns to the document.
    commands.register(Commands.showPreview.id, async ({ window, surface }) => {
      if (!window) return
      if (surface === window.preview) window.focus()
      else await window.showPreview()
    })
    // Two-step shortcut (Cmd+K V): works from the document, and from the menu anywhere.
    commands.register(Commands.showPreviewToSide.id, ({ window }) => window?.showPreviewToSide())
  }
}
