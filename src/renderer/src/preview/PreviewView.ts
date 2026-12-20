import type { DocumentInfo, SourceTarget } from '@shared/ipc/contract'
import type { OperatingSystem } from '@shared/keybindings/KeySequence'
import type { DocumentResources } from '@shared/preview/DocumentResources'
import { CursorMarker } from './CursorMarker'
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
  /** The <style> blocks of the components in use, in the `components` layer. */
  private readonly componentStyles: HTMLStyleElement
  /** Scrolls the document along with the editor. */
  readonly scrolling: PreviewScroller
  /** Marks the block that holds the editor's cursor. */
  readonly cursor: CursorMarker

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
   * Replaces the document. The scroll position stays where it was; when the
   * preview follows the editor, `scrolling.rendered` puts it back in place.
   *
   * Image sources are resolved against the document's folder first, in a
   * <template>: its content is inert, so nothing loads from the wrong place.
   */
  show(html: string, styles: readonly string[], resources: DocumentResources): void {
    const css = styles.length > 0 ? `@layer components {\n${styles.join('\n')}\n}` : ''
    if (this.componentStyles.textContent !== css) this.componentStyles.textContent = css

    const template = document.createElement('template')
    template.innerHTML = html
    for (const image of template.content.querySelectorAll('img[src]')) {
      image.setAttribute('src', resources.resolve(image.getAttribute('src') ?? ''))
    }
    this.content.replaceChildren(template.content)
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
