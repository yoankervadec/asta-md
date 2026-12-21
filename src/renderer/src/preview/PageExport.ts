import type { PageExportOptions } from '@shared/ipc/contract'
import { DOCUMENT_RESOURCE_SCHEME } from '@shared/preview/DocumentResources'
import { TASK_CHECKBOX_CLASS } from '@shared/preview/taskLists'
import { embedFonts, fontsToEmbed, unquote, type FontFaceSource } from './exportFonts'
import type { PreviewView } from './PreviewView'
import { standalonePage, stylesText } from './standalonePage'

/**
 * Turns what the preview shows into a page that stands alone (Export as HTML,
 * and the PDF printed from it): the rendered document, its images from disk
 * embedded, inside every stylesheet the preview uses, built-in, components'
 * and the user's, as text, with the fonts the page used (KaTeX's) embedded.
 *
 * Images from the web stay links: they load wherever the page is opened.
 */
export class PageExport {
  constructor(
    private readonly view: PreviewView,
    /** An image from disk as a data: URL, read by main; null if it cannot be. */
    private readonly readImage: (url: string) => Promise<string | null>,
    /** A font of the page's stylesheets as a data: URL, read by main; null if it cannot be. */
    private readonly readFont: (url: string) => Promise<string | null>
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
    const css = stylesText(
      Array.from(document.styleSheets, (sheet) => sheet.cssRules),
      options
    )
    return standalonePage({
      title,
      environment,
      accent: document.documentElement.dataset.accent,
      css: await this.withFonts(css),
      body: content.innerHTML,
      options
    })
  }

  /** The CSS with the fonts the page used embedded. */
  private async withFonts(css: string): Promise<string> {
    // Laid out, so that the fonts its text needs are loading; then loaded.
    document.body.getBoundingClientRect()
    await document.fonts.ready
    const used = new Set<string>()
    for (const face of document.fonts) {
      if (face.status === 'loaded') used.add(unquote(face.family))
    }
    const fonts = fontsToEmbed(fontFaces(), used)
    const embedded = new Map<string, string>()
    for (const { token, url } of fonts) {
      const data = await this.readFont(url)
      if (data) embedded.set(token, data)
    }
    return embedFonts(css, embedded)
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

/** Every @font-face of the page's stylesheets, wherever it is (in a layer...). */
function fontFaces(): FontFaceSource[] {
  const faces: FontFaceSource[] = []
  const visit = (rules: CSSRuleList, base: string): void => {
    for (const rule of rules) {
      if (rule instanceof CSSFontFaceRule) {
        faces.push({
          family: rule.style.getPropertyValue('font-family'),
          src: rule.style.getPropertyValue('src'),
          base
        })
      } else if (rule instanceof CSSGroupingRule || rule instanceof CSSLayerBlockRule) {
        visit(rule.cssRules, base)
      }
    }
  }
  for (const sheet of document.styleSheets) visit(sheet.cssRules, sheet.href ?? document.baseURI)
  return faces
}
