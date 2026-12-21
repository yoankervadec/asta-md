import { Commands, type CommandId } from '@shared/commands/commands'
import type { WindowArranger } from '../windows/WindowArranger'
import type { WindowPreset } from '../windows/windowLayout'
import type { CommandContribution, CommandService } from './CommandService'

/** Each window preset command, and the place it sends the window to. */
const PRESETS: ReadonlyArray<readonly [CommandId, WindowPreset]> = [
  [Commands.moveWindowLeftThird.id, 'leftThird'],
  [Commands.moveWindowRightThird.id, 'rightThird'],
  [Commands.moveWindowFullHeight.id, 'fullHeight'],
  [Commands.moveWindowFullWidth.id, 'fullWidth']
]

/**
 * Commands about the window in front, be it a document or its preview: each
 * has its own pin and its own place, so these never touch the other one.
 */
export class WindowCommands implements CommandContribution {
  constructor(private readonly arranger: WindowArranger) {}

  register(commands: CommandService): void {
    commands.register(Commands.toggleAlwaysOnTop.id, ({ surface }) => surface?.pin.toggle())
    for (const [id, preset] of PRESETS) {
      commands.register(id, ({ surface }) =>
        surface ? this.arranger.applyPreset(surface.browserWindow, preset) : undefined
      )
    }
    commands.register(Commands.reloadWindow.id, ({ surface }) => surface?.reload())
    commands.register(Commands.toggleDevTools.id, ({ surface }) =>
      surface?.browserWindow.webContents.toggleDevTools()
    )
  }
}
