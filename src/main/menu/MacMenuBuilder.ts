import { app, type MenuItemConstructorOptions } from 'electron'
import { MenuBuilder } from './MenuBuilder'

export class MacMenuBuilder extends MenuBuilder {
  protected template(): MenuItemConstructorOptions[] {
    return [
      this.appMenu(),
      { label: 'File', submenu: this.fileItems() },
      this.editMenu(),
      this.selectionMenu(),
      // Format and the rest will be added here in later phases.
      this.viewMenu(),
      this.windowMenu(),
      {
        role: 'help',
        submenu: [this.command('showWelcome'), this.command('showKeyboardShortcuts')]
      }
    ]
  }

  protected recentItems(): MenuItemConstructorOptions[] {
    return [
      {
        label: 'Open Recent',
        role: 'recentDocuments',
        submenu: [{ label: 'Clear Menu', role: 'clearRecentDocuments' }]
      }
    ]
  }

  /** macOS's Window menu (the open windows are listed after these), with the presets. */
  private windowMenu(): MenuItemConstructorOptions {
    return {
      role: 'windowMenu',
      submenu: [
        { role: 'minimize' },
        { role: 'zoom' },
        this.separator,
        this.moveAndResizeMenu(),
        this.separator,
        { role: 'front' }
      ]
    }
  }

  private appMenu(): MenuItemConstructorOptions {
    return {
      label: app.name,
      submenu: [
        { role: 'about' },
        this.command('checkForUpdates'),
        this.separator,
        this.command('openSettingsJson'),
        this.command('openEditorStylesheet'),
        this.command('openPreviewStylesheet'),
        this.environmentMenu(),
        this.separator,
        { role: 'services' },
        this.separator,
        { role: 'hide' },
        { role: 'hideOthers' },
        { role: 'unhide' },
        this.separator,
        { role: 'quit' }
      ]
    }
  }
}
