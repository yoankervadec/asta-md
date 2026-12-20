import type { UserStyleSheetId, UserStyleSheets } from '@shared/ipc/contract'

/**
 * Injects a page's user stylesheets (editor.css or preview.css, global then the
 * environment's) and swaps their content whenever the files change on disk.
 * The page's composition root passes on the changes, from its own channel.
 *
 * All of the app's own CSS sits in the `app` cascade layer, and these sheets are
 * unlayered, so a user rule always beats an app rule, whatever its specificity.
 * They are appended to <head> once, at startup, so they come after any style
 * the page adds later (component styles in the preview).
 */
export class UserStyleController {
  private readonly elements = new Map<UserStyleSheetId, HTMLStyleElement>()

  constructor(
    initial: UserStyleSheets,
    private readonly head: HTMLElement = document.head
  ) {
    this.apply(initial)
  }

  apply(sheets: UserStyleSheets): void {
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
