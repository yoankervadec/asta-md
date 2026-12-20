import type { MenuItemConstructorOptions } from 'electron'
import {
  ContextMenuBuilder,
  type ContextMenuActions,
  type ContextMenuContext
} from './ContextMenuBuilder'

/** Longest selection quoted in full in "Look Up": longer ones are cut with an ellipsis. */
const LOOK_UP_MAX_LENGTH = 24

/** The right-click menu as macOS apps word and arrange it (TextEdit's, minus Font). */
export class MacContextMenuBuilder extends ContextMenuBuilder {
  protected readonly labels = {
    noSuggestions: 'No Guesses Found',
    learnSpelling: 'Learn Spelling'
  }

  protected lookUpItems(
    context: ContextMenuContext,
    actions: ContextMenuActions
  ): MenuItemConstructorOptions[] {
    const text = context.selectionText.trim().replace(/\s+/g, ' ')
    if (!text) return []
    const quoted =
      text.length > LOOK_UP_MAX_LENGTH ? `${text.slice(0, LOOK_UP_MAX_LENGTH).trimEnd()}…` : text
    return [{ label: `Look Up “${quoted}”`, click: () => actions.lookUp() }]
  }

  protected speechItems(context: ContextMenuContext): MenuItemConstructorOptions[] {
    if (!context.isEditable && !context.selectionText.trim()) return []
    return [
      {
        label: 'Speech',
        submenu: [{ role: 'startSpeaking' }, { role: 'stopSpeaking' }]
      }
    ]
  }
}
