import { Menu, type BrowserWindow, type ContextMenuParams, type WebContents } from 'electron'
import type { ContextMenuActions, ContextMenuBuilder } from './ContextMenuBuilder'

/**
 * Spelling suggestions for a word, asked of the page that shows it. Needed because
 * on macOS Electron reports the misspelled word but never its suggestions, while
 * the page's own spell checker (webFrame) has them.
 */
export type SpellingSuggestions = (webContents: WebContents, word: string) => Promise<string[]>

/**
 * Shows the right-click menu of every window it is attached to, built by the
 * platform's ContextMenuBuilder from what was clicked.
 */
export class ContextMenus {
  constructor(
    private readonly builder: ContextMenuBuilder,
    private readonly suggestionsFor: SpellingSuggestions
  ) {}

  attach(window: BrowserWindow): void {
    window.webContents.on('context-menu', (_event, params) => void this.show(window, params))
  }

  private async show(window: BrowserWindow, params: ContextMenuParams): Promise<void> {
    const { webContents } = window
    const word = params.misspelledWord
    let suggestions = params.dictionarySuggestions
    if (word && suggestions.length === 0) {
      suggestions = await this.suggestionsFor(webContents, word).catch(() => [])
    }
    if (window.isDestroyed()) return

    const actions: ContextMenuActions = {
      replaceMisspelling: (replacement) => webContents.replaceMisspelling(replacement),
      learnSpelling: (learned) => webContents.session.addWordToSpellCheckerDictionary(learned),
      lookUp: () => webContents.showDefinitionForSelection()
    }
    const template = this.builder.template(
      {
        misspelledWord: word,
        suggestions,
        selectionText: params.selectionText,
        isEditable: params.isEditable,
        editFlags: params.editFlags
      },
      actions
    )
    if (template.length === 0) return
    // With the frame, macOS adds Writing Tools (and its other services) to the menu.
    Menu.buildFromTemplate(template).popup({ window, frame: params.frame ?? undefined })
  }
}
