import { DOCUMENT_RESOURCE_SCHEME, type DocumentResources } from '@shared/preview/DocumentResources'
import { TASK_CHECKBOX_CLASS, TASK_ITEM_CLASS } from '@shared/preview/taskLists'
import {
  CODE_IN_PRE_STYLE,
  ELEMENT_STYLES,
  TASK_ITEM_STYLE,
  mergeStyle,
  tokenStyle
} from './richStyles'

/** A task's box, as a character: apps pasted into drop form controls. */
const BOX = '\u2610'
const TICKED_BOX = '\u2612'

/**
 * Rendered Markdown made into rich text for the clipboard: what word
 * processors and mail keep on paste. Styles are inline (richStyles.ts),
 * classes, ids, scripts, stylesheets and comments go, task checkboxes become
 * box characters, and images load from where the document says.
 *
 * Images from disk cannot be read here: `localImages` lists them, and `html`
 * embeds the ones it is given (data: URLs, read by main), leaving out the rest.
 */
export class RichHtml {
  private readonly content: DocumentFragment
  /** The images from disk, as `asta-resource:` URLs, each once. */
  readonly localImages: readonly string[]

  /**
   * @param inline the HTML of a run of text within a line: a paragraph around
   *   all of it is taken away, so it pastes into a sentence.
   */
  constructor(html: string, resources: DocumentResources, inline: boolean) {
    const template = document.createElement('template')
    template.innerHTML = html
    this.content = template.content
    if (inline) unwrapParagraph(this.content)
    simplify(this.content, resources)
    this.localImages = [
      ...new Set(
        [...this.content.querySelectorAll('img')]
          .map((image) => image.getAttribute('src') ?? '')
          .filter(isLocal)
      )
    ]
  }

  /** The HTML, with images from disk embedded from `images` (by URL), or left out. */
  html(images: ReadonlyMap<string, string | null> = new Map()): string {
    const copy = this.content.cloneNode(true) as DocumentFragment
    for (const image of copy.querySelectorAll('img')) {
      const src = image.getAttribute('src') ?? ''
      if (!isLocal(src)) continue
      const data = images.get(src)
      if (data) image.setAttribute('src', data)
      else image.remove()
    }
    const holder = document.createElement('div')
    holder.append(copy)
    return holder.innerHTML
  }
}

function isLocal(src: string): boolean {
  return src.startsWith(`${DOCUMENT_RESOURCE_SCHEME}:`)
}

/** One paragraph, alone: its content instead. */
function unwrapParagraph(content: DocumentFragment): void {
  const nodes = [...content.childNodes].filter(
    (node) => node.nodeType !== Node.TEXT_NODE || node.textContent?.trim()
  )
  const only = nodes.length === 1 ? nodes[0] : undefined
  if (only instanceof HTMLParagraphElement) only.replaceWith(...only.childNodes)
}

function simplify(content: DocumentFragment, resources: DocumentResources): void {
  for (const element of content.querySelectorAll('style, script, link, meta')) element.remove()
  removeComments(content)
  for (const box of content.querySelectorAll(`input.${TASK_CHECKBOX_CLASS}`)) {
    box.replaceWith((box as HTMLInputElement).hasAttribute('checked') ? TICKED_BOX : BOX)
  }
  for (const element of content.querySelectorAll('*')) styleElement(element, resources)
  for (const element of content.querySelectorAll('[class], [id]')) {
    element.removeAttribute('class')
    element.removeAttribute('id')
  }
}

function styleElement(element: Element, resources: DocumentResources): void {
  const tag = element.localName
  let extra = ELEMENT_STYLES[tag] ?? ''
  if (tag === 'code' && element.parentElement?.localName === 'pre') extra = CODE_IN_PRE_STYLE
  if (element.classList.contains(TASK_ITEM_CLASS)) extra = TASK_ITEM_STYLE
  if (tag === 'span') extra = tokenStyle([...element.classList])
  if (tag === 'img')
    element.setAttribute('src', resources.resolve(element.getAttribute('src') ?? ''))
  if (extra) element.setAttribute('style', mergeStyle(extra, element.getAttribute('style')))
}

function removeComments(content: DocumentFragment): void {
  const walker = document.createTreeWalker(content, NodeFilter.SHOW_COMMENT)
  const comments: Node[] = []
  for (let node = walker.nextNode(); node; node = walker.nextNode()) comments.push(node)
  for (const comment of comments) comment.parentNode?.removeChild(comment)
}
