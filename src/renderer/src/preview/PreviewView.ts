import type { DocumentInfo } from '@shared/ipc/contract'
import type { OperatingSystem } from '@shared/keybindings/KeySequence'
import type { DocumentResources } from '@shared/preview/DocumentResources'

/**
 * The preview window's page, as DOM: a title bar (draggable, with the document's
 * name) above the rendered document. It shows what it is given and decides
 * nothing; PreviewPage does the rendering.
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
  private readonly scroller: HTMLElement
  private readonly content: HTMLElement
  /** The <style> blocks of the components in use, in the `components` layer. */
  private readonly componentStyles: HTMLStyleElement

  constructor(
    root: HTMLElement,
    os: OperatingSystem,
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
    this.titleBar.append(this.title)
    this.scroller.append(this.content)
    this.frame.append(this.titleBar, this.scroller)
    root.append(this.frame)

    this.componentStyles = document.createElement('style')
    this.componentStyles.dataset.componentStyles = ''
    document.head.append(this.componentStyles)

    // The title bar's edge appears once the document scrolls under it, as in the editor.
    this.scroller.addEventListener('scroll', () => {
      this.titleBar.dataset.edge = String(this.scroller.scrollTop > 0)
    })
    this.trackWindowFocus()
  }

  setDocument(document: DocumentInfo): void {
    this.title.replaceChildren(document.displayName, this.label)
    this.title.title = document.filePath ?? ''
  }

  /** Names the environment on the root, for `[data-environment="lecture"]` rules. */
  setEnvironment(name: string | null): void {
    if (name) this.html.dataset.environment = name
    else delete this.html.dataset.environment
  }

  /**
   * Replaces the document. The scroll position stays where it was, so the part
   * being read stays in view while the user types elsewhere.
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

function element(tag: string, className: string): HTMLElement {
  const created = document.createElement(tag)
  created.className = className
  return created
}
