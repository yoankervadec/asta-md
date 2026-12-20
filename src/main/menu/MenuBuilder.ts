import { BrowserWindow, Menu, type MenuItemConstructorOptions } from 'electron'
import { Commands, type CommandKey } from '@shared/commands/commands'
import type { KeybindingResolver } from '@shared/keybindings/KeybindingResolver'
import type { CommandService } from '../commands/CommandService'
import type { WindowManager } from '../windows/WindowManager'

export interface MenuBuilderDeps {
  readonly commands: CommandService
  readonly windows: WindowManager
  readonly keybindings: KeybindingResolver
}

const SEPARATOR: MenuItemConstructorOptions = { type: 'separator' }

/**
 * Builds the native menu bar from commands. Menu items never contain logic: each
 * one runs a command by id, and its shortcut comes from the keybinding rules, so
 * the menu, the shortcuts and (later) the palette always agree.
 *
 * Subclasses arrange the menus the way each OS expects; the sections shared by
 * every OS live here.
 */
export abstract class MenuBuilder {
  constructor(protected readonly deps: MenuBuilderDeps) {}

  build(): Menu {
    return Menu.buildFromTemplate(this.template())
  }

  protected abstract template(): MenuItemConstructorOptions[]

  protected readonly separator = SEPARATOR

  /** A menu item that runs a command. The item id is the command id. */
  protected command(
    key: CommandKey,
    overrides: Partial<MenuItemConstructorOptions> = {}
  ): MenuItemConstructorOptions {
    const { id, title } = Commands[key]
    const { windows, commands, keybindings } = this.deps
    return {
      id,
      label: title,
      accelerator: keybindings.primaryFor(id)?.toAccelerator(keybindings.os),
      click: (_item, focusedWindow) => {
        const window =
          focusedWindow instanceof BrowserWindow
            ? windows.fromBrowserWindow(focusedWindow)
            : undefined
        void commands.execute(id, { window })
      },
      ...overrides
    }
  }

  protected fileItems(): MenuItemConstructorOptions[] {
    return [
      this.command('newFile'),
      this.command('openFile'),
      ...this.recentItems(),
      this.separator,
      this.command('save'),
      this.command('saveAs'),
      this.separator,
      this.command('closeWindow')
    ]
  }

  /** "Open Recent": native on macOS, nothing elsewhere for now. */
  protected recentItems(): MenuItemConstructorOptions[] {
    return []
  }

  protected editMenu(): MenuItemConstructorOptions {
    return {
      label: 'Edit',
      submenu: [
        this.command('undo'),
        this.command('redo'),
        this.separator,
        // Clipboard roles fire real cut/copy/paste events, which the editor handles
        // (including VS Code's "copy the whole line when nothing is selected").
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        this.command('selectAll')
      ]
    }
  }

  protected viewMenu(): MenuItemConstructorOptions {
    return {
      label: 'View',
      submenu: [
        this.command('toggleAlwaysOnTop', { type: 'checkbox' }),
        this.separator,
        { role: 'togglefullscreen' },
        this.separator,
        this.command('toggleDevTools')
      ]
    }
  }
}
