import type { PageExportOptions } from '@shared/ipc/contract'
import { DOCUMENT_RESOURCE_SCHEME } from '@shared/preview/DocumentResources'
import { TASK_CHECKBOX_CLASS } from '@shared/preview/taskLists'
import type { PreviewView } from './PreviewView'
import { standalonePage, stylesText } from './standalonePage'

/**
 * Turns what the preview shows into a page that stands alone (Export as HTML,
 * and the PDF printed from it): the rendered document, its images from disk
 * embedded, inside every stylesheet the preview uses, built-in, components'
 * and the user's, as text.
 *
 * Images from the web stay links: they load wherever the page is opened.
 */
export class PageExport {
  constructor(
    private readonly view: PreviewView,
    /** An image from disk as a data: URL, read by main; null if it cannot be. */
    private readonly readImage: (url: string) => Promise<string | null>
  ) {}

  async build(
    title: string,
    environment: string | null,
    options: PageExportOptions
  ): Promise<string> {
    const content = this.view.exportContent()
    // Nothing in an export can change the text: its task checkboxes only show.
    for (const box of content.querySelectorAll(`input.${TASK_CHECKBOX_CLASS}`)) {
      box.setAttribute('disabled', '')
    }
    await this.embedImages(content)
    return standalonePage({
      title,
      environment,
      css: stylesText(
        Array.from(document.styleSheets, (sheet) => sheet.cssRules),
        options
      ),
      body: content.innerHTML,
      options
    })
  }

  private async embedImages(content: HTMLElement): Promise<void> {
    const local = [...content.querySelectorAll('img')].filter((image) =>
      image.getAttribute('src')?.startsWith(`${DOCUMENT_RESOURCE_SCHEME}:`)
    )
    // The same image shown twice is read once.
    const urls = new Map<string, Promise<string | null>>()
    for (const image of local) {
      const src = image.getAttribute('src')!
      if (!urls.has(src)) urls.set(src, this.readImage(src))
    }
    for (const image of local) {
      const data = await urls.get(image.getAttribute('src')!)
      // One that cannot be read would not load from the export either.
      if (data) image.setAttribute('src', data)
      else image.removeAttribute('src')
    }
  }
}
