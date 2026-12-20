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
          this.separator,
          { role: 'quit', label: 'Exit' }
        ]
      },
      this.editMenu(),
      this.viewMenu()
    ]
  }
}
