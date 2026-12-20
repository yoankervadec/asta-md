import type { MenuItemConstructorOptions } from 'electron'

/** What was right-clicked: the parts of Electron's context-menu params the menu uses. */
export interface ContextMenuContext {
  /** The misspelled word under the pointer, or "". */
  readonly misspelledWord: string
  /** Replacements for it, best first (may be empty). */
  readonly suggestions: readonly string[]
  readonly selectionText: string
  readonly isEditable: boolean
  readonly editFlags: {
    readonly canCut: boolean
    readonly canCopy: boolean
    readonly canPaste: boolean
  }
}

/** What the menu's own items do, on the page that was right-clicked. */
export interface ContextMenuActions {
  replaceMisspelling(replacement: string): void
  /** Adds the word to the spelling dictionary (the system's, on macOS). */
  learnSpelling(word: string): void
  /** macOS: the dictionary panel for the selection. */
  lookUp(): void
}

const SEPARATOR: MenuItemConstructorOptions = { type: 'separator' }

/**
 * Builds the right-click menu of a page, from what was clicked. Like the menu bar's
 * MenuBuilder, subclasses arrange it the way each OS expects: the spelling and
 * clipboard sections are shared, macOS adds Look Up and Speech.
 *
 * It only builds a template, so it can be tested without Electron; ContextMenus
 * shows it. macOS adds Writing Tools and its other services to the menu by itself.
 */
export abstract class ContextMenuBuilder {
  /** The menu's items; empty when there is nothing to offer. */
  template(context: ContextMenuContext, actions: ContextMenuActions): MenuItemConstructorOptions[] {
    const sections = [
      this.spellingItems(context, actions),
      this.lookUpItems(context, actions),
      this.clipboardItems(context),
      this.speechItems(context)
    ].filter((section) => section.length > 0)
    return sections.flatMap((section, index) => (index === 0 ? section : [SEPARATOR, ...section]))
  }

  protected abstract readonly labels: {
    readonly noSuggestions: string
    readonly learnSpelling: string
  }

  protected spellingItems(
    context: ContextMenuContext,
    actions: ContextMenuActions
  ): MenuItemConstructorOptions[] {
    const word = context.misspelledWord
    if (!word) return []
    const suggestions: MenuItemConstructorOptions[] = context.suggestions.map((suggestion) => ({
      label: suggestion,
      click: () => actions.replaceMisspelling(suggestion)
    }))
    if (suggestions.length === 0) {
      suggestions.push({ label: this.labels.noSuggestions, enabled: false })
    }
    return [
      ...suggestions,
      SEPARATOR,
      { label: this.labels.learnSpelling, click: () => actions.learnSpelling(word) }
    ]
  }

  /** macOS: Look Up the selection. */
  protected abstract lookUpItems(
    context: ContextMenuContext,
    actions: ContextMenuActions
  ): MenuItemConstructorOptions[]

  /**
   * Cut, Copy and Paste in editable text, greyed out when they cannot apply (as
   * macOS does); only Copy elsewhere, when something is selected.
   */
  protected clipboardItems(context: ContextMenuContext): MenuItemConstructorOptions[] {
    const { editFlags } = context
    if (!context.isEditable) {
      return context.selectionText.trim() ? [{ role: 'copy', enabled: editFlags.canCopy }] : []
    }
    return [
      { role: 'cut', enabled: editFlags.canCut },
      { role: 'copy', enabled: editFlags.canCopy },
      { role: 'paste', enabled: editFlags.canPaste }
    ]
  }

  /** macOS: Speech. */
  protected abstract speechItems(context: ContextMenuContext): MenuItemConstructorOptions[]
}
