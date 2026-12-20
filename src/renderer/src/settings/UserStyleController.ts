import type { AstaBridge } from '@shared/ipc/bridge'
import type { UserStyleSheetId, UserStyleSheets } from '@shared/ipc/contract'

/**
 * Injects the user's stylesheets (editor.css...) into the page and swaps their
 * content whenever the files change on disk.
 *
 * All of the app's own CSS sits in the `app` cascade layer, and these sheets are
 * unlayered, so a user rule always beats an app rule, whatever its specificity.
 */
export class UserStyleController {
  private readonly elements = new Map<UserStyleSheetId, HTMLStyleElement>()

  constructor(
    bridge: AstaBridge,
    initial: UserStyleSheets,
    private readonly head: HTMLElement = document.head
  ) {
    this.apply(initial)
    bridge.on('styles:changed', (sheets) => this.apply(sheets))
  }

  private apply(sheets: UserStyleSheets): void {
    for (const [id, css] of Object.entries(sheets) as [UserStyleSheetId, string][]) {
      this.elementFor(id).textContent = css
    }
  }

  private elementFor(id: UserStyleSheetId): HTMLStyleElement {
    let element = this.elements.get(id)
    if (!element) {
      element = document.createElement('style')
      element.dataset.userStylesheet = id
      this.head.append(element)
      this.elements.set(id, element)
    }
    return element
  }
}
