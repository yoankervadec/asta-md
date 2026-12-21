import { BrowserWindow, Menu, type MenuItemConstructorOptions } from 'electron'
import { Commands, commandTitle, type CommandKey } from '@shared/commands/commands'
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
 * the menu, the shortcuts and the command bar always agree.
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
    const { id } = Commands[key]
    const { windows, commands, keybindings } = this.deps
    return {
      id,
      label: commandTitle(Commands[key], keybindings.os),
      accelerator: keybindings.primaryFor(id)?.toAccelerator(keybindings.os),
      click: (_item, focusedWindow) => {
        const target =
          focusedWindow instanceof BrowserWindow ? windows.targetOf(focusedWindow) : undefined
        void commands.execute(id, { window: target?.document, surface: target?.surface })
      },
      ...overrides
    }
  }

  protected fileItems(): MenuItemConstructorOptions[] {
    return [
      this.command('newFile'),
      this.command('openFile'),
      ...this.recentItems(),
      this.command('quickOpen'),
      this.separator,
      this.command('save'),
      this.command('saveAs'),
      this.separator,
      this.command('exportHtml'),
      this.command('exportPdf'),
      this.separator,
      this.command('revealFileInOS'),
      this.separator,
      this.command('closeWindow')
    ]
  }

  /** "Open Recent": native on macOS, nothing elsewhere for now. */
  protected recentItems(): MenuItemConstructorOptions[] {
    return []
  }

  /** Preferences of the document's environment, next to the global ones. */
  protected environmentMenu(): MenuItemConstructorOptions {
    return {
      label: 'Environment',
      submenu: [
        this.command('changeEnvironment'),
        this.command('setFolderEnvironment'),
        this.separator,
        this.command('openEnvironmentSettings'),
        this.command('openEnvironmentStylesheet'),
        this.command('openEnvironmentPreviewStylesheet'),
        this.command('revealEnvironmentsFolder')
      ]
    }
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
        // Copy puts rich text beside the Markdown in a Markdown document.
        { role: 'copy' },
        this.command('copyAsMarkdown'),
        { role: 'paste' },
        this.command('selectAll'),
        this.separator,
        this.command('find'),
        this.command('replace'),
        this.command('findNext'),
        this.command('findPrevious'),
        this.separator,
        this.command('commentLine'),
        this.command('formatDocument')
      ]
    }
  }

  /** Same grouping as VS Code's Selection menu. */
  protected selectionMenu(): MenuItemConstructorOptions {
    return {
      label: 'Selection',
      submenu: [
        this.command('expandLineSelection'),
        this.separator,
        this.command('copyLinesUp'),
        this.command('copyLinesDown'),
        this.command('moveLinesUp'),
        this.command('moveLinesDown'),
        this.command('deleteLines'),
        this.separator,
        this.command('insertCursorAbove'),
        this.command('insertCursorBelow'),
        this.command('addSelectionToNextFindMatch'),
        this.command('selectHighlights')
      ]
    }
  }

  /** The window presets, as macOS names them (Window > Move & Resize). */
  protected moveAndResizeMenu(): MenuItemConstructorOptions {
    return {
      label: 'Move & Resize',
      submenu: [
        this.command('moveWindowLeftThird'),
        this.command('moveWindowRightThird'),
        this.separator,
        this.command('moveWindowFullHeight'),
        this.command('moveWindowFullWidth')
      ]
    }
  }

  protected viewMenu(): MenuItemConstructorOptions {
    return {
      label: 'View',
      submenu: [
        this.command('showCommands'),
        this.command('goToHeading'),
        this.command('showPreview'),
        this.command('showPreviewToSide'),
        this.separator,
        this.command('toggleWordWrap'),
        this.command('toggleTypewriterMode'),
        this.command('toggleFocusMode'),
        this.command('toggleStatusBar'),
        this.command('showWordCount'),
        {
          label: 'Folding',
          submenu: [
            this.command('fold'),
            this.command('unfold'),
            // Two-step shortcuts (Cmd+K Cmd+0) cannot be shown in native menus.
            this.command('foldAll'),
            this.command('unfoldAll'),
            this.separator,
            this.command('foldLevel1'),
            this.command('foldLevel2'),
            this.command('foldLevel3'),
            this.command('foldLevel4'),
            this.command('foldLevel5'),
            this.command('foldLevel6')
          ]
        },
        this.separator,
        this.command('fontZoomIn'),
        this.command('fontZoomOut'),
        this.command('fontZoomReset'),
        this.separator,
        this.command('toggleAlwaysOnTop', { type: 'checkbox' }),
        { role: 'togglefullscreen' },
        this.separator,
        this.command('reloadWindow'),
        this.command('toggleDevTools')
      ]
    }
  }
}
