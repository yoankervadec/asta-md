import { ALL_COMMANDS } from '@shared/commands/commands'
import type { KeybindingResolver } from '@shared/keybindings/KeybindingResolver'
import { Store } from '../base/Store'
import type { EditorController } from '../editor/EditorController'
import { ShortcutCatalog, type ShortcutGroup } from './ShortcutCatalog'

export interface ShortcutSheetState {
  readonly open: boolean
  /** Increases each time the sheet opens, so the view starts with an empty filter. */
  readonly session: number
}

/**
 * The Keyboard Shortcuts sheet: a transient overlay listing every shortcut,
 * grouped by category and filtered as you type. This class holds whether it is
 * open and what it lists; ShortcutSheetView draws it.
 */
export class ShortcutSheet extends Store<ShortcutSheetState> {
  private readonly catalog: ShortcutCatalog

  constructor(
    private readonly editor: EditorController,
    keybindings: KeybindingResolver
  ) {
    super({ open: false, session: 0 })
    this.catalog = new ShortcutCatalog(ALL_COMMANDS, keybindings)
  }

  toggle(): void {
    if (this.current.open) this.hide()
    else this.update({ open: true, session: this.current.session + 1 })
  }

  search(query: string): ShortcutGroup[] {
    return this.catalog.search(query)
  }

  /** Closes the sheet and gives the keyboard back to the editor. */
  hide(): void {
    if (!this.current.open) return
    this.update({ open: false })
    this.editor.focus()
  }
}
