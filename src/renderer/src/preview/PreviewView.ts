import type { DocumentInfo, SourceTarget, TaskToggle } from '@shared/ipc/contract'
import type { OperatingSystem } from '@shared/keybindings/KeySequence'
import type { DocumentResources } from '@shared/preview/DocumentResources'
import { isClosingMarker, readOpeningMarker } from '@shared/preview/sourceMarkers'
import { matchEnds } from '@shared/preview/matchEnds'
import { TASK_CHECKBOX_CLASS } from '@shared/preview/taskLists'
import { CursorMarker } from './CursorMarker'
import { DiagramRenderer } from './DiagramRenderer'
import { PreviewScroller } from './PreviewScroller'

/** What the title bar's pin button shows, and what a click on it does. */
export interface PinButtonOptions {
  readonly pinned: boolean
  /** Shortcut label for the tooltip, when the command has one. */
  readonly shortcut: string | undefined
  readonly onToggle: () => void
}

/**
 * The preview window's page, as DOM: a title bar (draggable, with the document's
 * name and the window's pin button) above the rendered document. It shows what
 * it is given and decides nothing; PreviewPage does the rendering.
 *
 * Plain DOM rather than React: the page is one static frame around HTML that
 * is replaced as a whole.
 */
export class PreviewView {
  private readonly frame: HTMLElement
  private readonly title: HTMLElement
  /** "Preview", after the document's name. */
  private readonly label: HTMLElement
  private readonly titleBar: HTMLElement
  private readonly pinButton: HTMLButtonElement
  private readonly pinShortcut: string | undefined
  private readonly scroller: HTMLElement
  private readonly content: HTMLElement
  /** What each top-level node of the content was made from (nodeKey), to compare with an update. */
  private readonly keys = new WeakMap<Node, string>()
  /** The <style> blocks of the components in use, in the `components` layer. */
  private readonly componentStyles: HTMLStyleElement
  /** Scrolls the document along with the editor. */
  readonly scrolling: PreviewScroller
  /** Marks the block that holds the editor's cursor. */
  readonly cursor: CursorMarker
  /** Draws the document's diagrams, after each update. */
  readonly diagrams: DiagramRenderer

  constructor(
    root: HTMLElement,
    os: OperatingSystem,
    pin: PinButtonOptions,
    private readonly html: HTMLElement = document.documentElement
  ) {
    this.frame = element('div', 'preview-window')
    this.frame.dataset.os = os
    this.titleBar = element('header', 'title-bar')
    this.title = element('div', 'title-bar__title')
    this.scroller = element('main', 'preview-window__scroller')
    this.content = element('article', 'preview-content')
    this.label = element('span', 'title-bar__label')
    this.label.textContent = 'Preview'
    this.pinShortcut = pin.shortcut
    this.pinButton = createPinButton(pin.onToggle)
    const actions = element('div', 'title-bar__actions')
    actions.append(this.pinButton)
    this.titleBar.append(this.title, actions)
    this.setPinned(pin.pinned)
    this.scroller.append(this.content)
    this.frame.append(this.titleBar, this.scroller)
    root.append(this.frame)
    this.scrolling = new PreviewScroller(this.scroller, this.content)
    this.cursor = new CursorMarker(this.content, this.scroller)
    this.diagrams = new DiagramRenderer(this.content)

    this.componentStyles = document.createElement('style')
    this.componentStyles.dataset.componentStyles = ''
    document.head.append(this.componentStyles)

    // The title bar's edge appears once the document scrolls under it, as in the editor.
    this.scroller.addEventListener('scroll', () => {
      this.titleBar.dataset.edge = String(this.scroller.scrollTop > 0)
    })
    this.trackWindowFocus()
  }

  /**
   * A link in the document was clicked: its destination as written. The page
   * never navigates itself.
   */
  onDidClickLink(listener: (href: string) => void): void {
    this.content.addEventListener('click', (event) => {
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null
      if (!link || event.button !== 0) return
      event.preventDefault()
      listener(link.getAttribute('href') ?? '')
    })
  }

  /** Glides to the element with this id (a heading); false if there is none. */
  revealId(id: string): boolean {
    const target = this.content.querySelector(`[id="${CSS.escape(id)}"]`)
    if (target) this.scrolling.reveal(target)
    return target !== null
  }

  /**
   * A task's checkbox was clicked: its item's document line, and the state the
   * click asks for. The box itself does not change: the text does, in the
   * editor, and the page shows it with the next render.
   */
  onDidClickTask(listener: (toggle: TaskToggle) => void): void {
    this.content.addEventListener('click', (event) => {
      const box = event.target
      if (!(box instanceof HTMLInputElement) || !box.classList.contains(TASK_CHECKBOX_CLASS)) return
      // During the click, `checked` already holds the new state; this puts it back.
      event.preventDefault()
      const line = itemLine(box)
      if (line !== undefined) listener({ line, done: box.checked })
    })
  }

  /** The user double-clicked the document: the line there, and the word it selected. */
  onDidDoubleClick(listener: (target: SourceTarget) => void): void {
    this.content.addEventListener('dblclick', (event) => {
      listener({ line: this.scrolling.lineAt(event.clientY), ...selectedWord() })
    })
  }

  setDocument(document: DocumentInfo): void {
    this.title.replaceChildren(document.displayName, this.label)
    this.title.title = document.filePath ?? ''
  }

  /** The same pin as the editor's title bar: upright on an accent background when pinned. */
  setPinned(pinned: boolean): void {
    const label = pinned ? 'Stop keeping on top' : 'Keep on top'
    this.pinButton.setAttribute('aria-pressed', String(pinned))
    this.pinButton.setAttribute('aria-label', label)
    this.pinButton.title = this.pinShortcut ? `${label} (${this.pinShortcut})` : label
    this.pinButton
      .querySelector('.pin-button__pin')
      ?.setAttribute('fill', pinned ? 'currentColor' : 'none')
  }

  /** Names the environment on the root, for `[data-environment="lecture"]` rules. */
  setEnvironment(name: string | null): void {
    if (name) this.html.dataset.environment = name
    else delete this.html.dataset.environment
  }

  /**
   * Shows the document, as new HTML. The scroll position stays where it was;
   * when the preview follows the editor, `scrolling.rendered` puts it back in
   * place.
   *
   * Image sources are resolved against the document's folder first, in a
   * <template>: its content is inert, so nothing loads from the wrong place.
   *
   * Only what changed is replaced: the top-level blocks the old and the new
   * page share at their start and at their end are kept, with only the line
   * numbers of their markers updated (a line added above shifts them all). A
   * keystroke then lays out one paragraph again, not the whole page, and
   * images, open <details> and the text selection in kept blocks stay as
   * they are.
   */
  show(html: string, styles: readonly string[], resources: DocumentResources): void {
    const css = styles.length > 0 ? `@layer components {\n${styles.join('\n')}\n}` : ''
    if (this.componentStyles.textContent !== css) this.componentStyles.textContent = css

    const template = document.createElement('template')
    template.innerHTML = html
    for (const image of template.content.querySelectorAll('img[src]')) {
      image.setAttribute('src', resources.resolve(image.getAttribute('src') ?? ''))
    }
    this.update(template.content)
    // Kept blocks keep their pictures; new ones are drawn.
    this.diagrams.draw()
  }

  /**
   * A copy of the rendered document, for an export: without the line markers,
   * which only the scroll sync uses.
   */
  exportContent(): HTMLElement {
    const copy = this.content.cloneNode(true) as HTMLElement
    const walker = document.createTreeWalker(copy, NodeFilter.SHOW_COMMENT)
    const markers: Node[] = []
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = (node as Comment).data
      if (readOpeningMarker(text) || isClosingMarker(text)) markers.push(node)
    }
    for (const marker of markers) marker.parentNode?.removeChild(marker)
    return copy
  }

  /** Makes the content's children like `next`'s, keeping the ones that are the same. */
  private update(next: DocumentFragment): void {
    const before = [...this.content.childNodes]
    const after = [...next.childNodes]
    const afterKeys = after.map(nodeKey)
    const { prefix, suffix } = matchEnds(
      before.map((node) => this.keys.get(node) ?? nodeKey(node)),
      afterKeys
    )
    for (let i = 0; i < prefix; i++) copyMarkers(before[i], after[i])
    for (let i = 1; i <= suffix; i++)
      copyMarkers(before[before.length - i], after[after.length - i])

    const end = before.length - suffix
    const anchor = suffix > 0 ? before[end] : null
    for (let i = prefix; i < end; i++) before[i].remove()
    const fresh = document.createDocumentFragment()
    for (let i = prefix; i < after.length - suffix; i++) {
      this.keys.set(after[i], afterKeys[i])
      fresh.append(after[i])
    }
    this.content.insertBefore(fresh, anchor)
  }

  /** Dims the title bar while another window has focus, as the editor does. */
  private trackWindowFocus(): void {
    const update = (): void => {
      this.frame.dataset.windowFocused = String(document.hasFocus())
    }
    window.addEventListener('focus', update)
    window.addEventListener('blur', update)
    update()
  }
}

const SVG = 'http://www.w3.org/2000/svg'

/** The pin button, drawn as in the editor (PinButton.tsx). */
function createPinButton(onToggle: () => void): HTMLButtonElement {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'title-bar__button pin-button'
  // A click must not take the focus from the page's text selection.
  button.addEventListener('mousedown', (event) => event.preventDefault())
  button.addEventListener('click', onToggle)

  const svg = document.createElementNS(SVG, 'svg')
  setAttributes(svg, { viewBox: '0 0 16 16', width: '14', height: '14', 'aria-hidden': 'true' })
  const pin = document.createElementNS(SVG, 'g')
  setAttributes(pin, {
    class: 'pin-button__pin',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '1.2',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round'
  })
  const head = document.createElementNS(SVG, 'rect')
  setAttributes(head, { x: '5.5', y: '1.5', width: '5', height: '5.5', rx: '1' })
  const needle = document.createElementNS(SVG, 'path')
  setAttributes(needle, { d: 'M4 7h8M8 7v7.5' })
  pin.append(head, needle)
  svg.append(pin)
  button.append(svg)
  return button
}

function setAttributes(target: Element, attributes: Record<string, string>): void {
  for (const [name, value] of Object.entries(attributes)) target.setAttribute(name, value)
}

function element(tag: string, className: string): HTMLElement {
  const created = document.createElement(tag)
  created.className = className
  return created
}

/** How much of the text before a double-clicked word is sent along with it. */
const CONTEXT_LENGTH = 24

/**
 * The word a double-click selected, and the text just before it in the same
 * text node, up to the line break: in the source, that text is on the same
 * line, with no markup in between. Nothing on an image or a blank.
 */
function selectedWord(): Pick<SourceTarget, 'text' | 'before'> {
  const selection = window.getSelection()
  const word = selection?.toString().trim()
  if (!selection || !word || selection.rangeCount === 0) return {}
  const range = selection.getRangeAt(0)
  if (!(range.startContainer instanceof Text)) return { text: word }
  const preceding = range.startContainer.data.slice(0, range.startOffset)
  const before = preceding.slice(preceding.lastIndexOf('\n') + 1).slice(-CONTEXT_LENGTH)
  return { text: word, before: before || undefined }
}

/** Line markers (sourceMarkers.ts), whose numbers change without the block changing. */
const MARKERS = /<!--\/?asta-lines[^>]*-->/g

/** What a node shows, line markers aside: equal keys, same node. */
function nodeKey(node: Node): string {
  if (node instanceof Element) return node.outerHTML.replace(MARKERS, '')
  if (node instanceof Comment) {
    if (readOpeningMarker(node.data)) return '<!--asta-lines-->'
    if (isClosingMarker(node.data)) return '<!--/asta-lines-->'
    return `<!--${node.data}-->`
  }
  return node.textContent ?? ''
}

/** Gives a kept node the line numbers of its markers in the new page. */
function copyMarkers(kept: Node, next: Node): void {
  if (kept instanceof Comment && next instanceof Comment) {
    if (kept.data !== next.data) kept.data = next.data
    return
  }
  if (!(kept instanceof Element)) return
  const keptComments = document.createTreeWalker(kept, NodeFilter.SHOW_COMMENT)
  const nextComments = document.createTreeWalker(next, NodeFilter.SHOW_COMMENT)
  for (
    let a = keptComments.nextNode(), b = nextComments.nextNode();
    a && b;
    a = keptComments.nextNode(), b = nextComments.nextNode()
  ) {
    if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue
  }
}

/**
 * The first document line of the list item holding `element`, from the marker
 * just before the item (sourceMarkers.ts). Undefined without one: a list in
 * raw HTML, or in a page rendered without markers.
 */
function itemLine(element: Element): number | undefined {
  const item = element.closest('li')
  for (let node = item?.previousSibling; node; node = node.previousSibling) {
    if (node instanceof Comment) return readOpeningMarker(node.data)?.from
    if (!(node instanceof Text) || node.data.trim()) return undefined
  }
  return undefined
}
