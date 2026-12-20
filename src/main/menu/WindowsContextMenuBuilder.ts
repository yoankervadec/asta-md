import type { MenuItemConstructorOptions } from 'electron'
import { ContextMenuBuilder } from './ContextMenuBuilder'

/** The right-click menu as Windows apps word it: spelling and clipboard only. */
export class WindowsContextMenuBuilder extends ContextMenuBuilder {
  protected readonly labels = {
    noSuggestions: 'No suggestions',
    learnSpelling: 'Add to dictionary'
  }

  protected lookUpItems(): MenuItemConstructorOptions[] {
    return []
  }

  protected speechItems(): MenuItemConstructorOptions[] {
    return []
  }
}
