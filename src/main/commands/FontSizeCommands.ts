import { Commands } from '@shared/commands/commands'
import { stepFontSize } from '@shared/settings/fontSize'
import type { SettingsService } from '../settings/SettingsService'
import type { DocumentWindow } from '../windows/DocumentWindow'
import type { WindowManager } from '../windows/WindowManager'
import type { CommandContext, CommandContribution, CommandService } from './CommandService'

const KEY = 'editor.fontSize'

/**
 * Increase / Decrease / Reset Font Size (Cmd+= / Cmd+- / Cmd+0).
 *
 * With one document window open, the size is the user's setting: it is written to
 * settings.json, so it is kept for next time. With several, it is a size for that
 * window only, so making one bigger does not resize the others. The same holds,
 * whatever the number of windows, when the document's environment sets the size
 * itself: the global value would not show there.
 *
 * Given in the preview, these do nothing: the preview keeps its own size.
 */
export class FontSizeCommands implements CommandContribution {
  constructor(
    private readonly windows: WindowManager,
    private readonly settings: SettingsService
  ) {}

  register(commands: CommandService): void {
    commands.register(Commands.fontZoomIn.id, (context) => this.step(context, 1))
    commands.register(Commands.fontZoomOut.id, (context) => this.step(context, -1))
    commands.register(Commands.fontZoomReset.id, (context) => this.reset(context))
  }

  private step(context: CommandContext, direction: 1 | -1): void {
    const window = this.documentIn(context)
    if (!window) return
    const size = stepFontSize(window.environment.settings[KEY], direction)
    if (this.savesToSettings(window) && this.settings.setValue(KEY, size)) {
      window.environment.setWindowOverride(KEY, undefined)
    } else {
      window.environment.setWindowOverride(KEY, size)
    }
  }

  /** Back to the size the settings files give: the default, unless set there. */
  private reset(context: CommandContext): void {
    const window = this.documentIn(context)
    if (!window) return
    window.environment.setWindowOverride(KEY, undefined)
    if (this.savesToSettings(window)) this.settings.setValue(KEY, undefined)
  }

  private savesToSettings(window: DocumentWindow): boolean {
    return this.windows.count === 1 && !window.environment.environmentSets(KEY)
  }

  /** The document's window, when the command was given there (not in its preview). */
  private documentIn({ window, surface }: CommandContext): DocumentWindow | undefined {
    return window && surface === window ? window : undefined
  }
}
