import type { MenuItemConstructorOptions } from 'electron'
import { MenuBuilder } from './MenuBuilder'

export class WindowsMenuBuilder extends MenuBuilder {
  protected template(): MenuItemConstructorOptions[] {
    return [
      {
        label: 'File',
        submenu: [
          ...this.fileItems(),
          this.separator,
          this.command('openSettingsJson'),
          this.command('openEditorStylesheet'),
          this.command('openPreviewStylesheet'),
          this.environmentMenu(),
          this.separator,
          { role: 'quit', label: 'Exit' }
        ]
      },
      this.editMenu(),
      this.selectionMenu(),
      this.viewMenu(),
      { label: 'Window', submenu: [this.moveAndResizeMenu()] },
      {
        label: 'Help',
        submenu: [
          this.command('showWelcome'),
          this.command('showKeyboardShortcuts'),
          this.separator,
          this.command('checkForUpdates')
        ]
      }
    ]
  }
}
