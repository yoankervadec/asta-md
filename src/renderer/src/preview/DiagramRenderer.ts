import type { Mermaid } from 'mermaid'
import { DIAGRAM_CLASS } from '@shared/preview/diagrams'

/** The colours a diagram is drawn in. */
export type DiagramScheme = 'auto' | 'light'

/** Mermaid's themes for a light page and a dark one. */
type Theme = 'default' | 'dark'

/** Pictures kept, so that a block rendered again shows at once, without a flash. */
const CACHE_SIZE = 50

/**
 * Draws the page's diagrams (diagrams.ts): each placeholder's source becomes
 * an SVG, with Mermaid, loaded the first time a page has a diagram (it is
 * large). Drawing is asynchronous, one diagram at a time; a picture is cached
 * by source and theme, so a diagram the page renders again (its block was
 * replaced) shows at once. A source Mermaid cannot read stays shown, with
 * the error below it.
 *
 * The source stays in the placeholder, hidden, beside the picture: the
 * diagrams can be drawn again in other colours (the system's dark mode).
 */
export class DiagramRenderer {
  private mermaid: Promise<Mermaid> | undefined
  /** Pictures by theme and source, least recently used first. */
  private readonly cache = new Map<string, string>()
  /** The drawing in progress: each waits for the one before. */
  private queue: Promise<void> = Promise.resolve()
  /** The latest drawing asked of each diagram: an earlier one that ends later is dropped. */
  private readonly jobs = new WeakMap<HTMLElement, number>()
  private count = 0
  private scheme: DiagramScheme = 'auto'
  private readonly dark = window.matchMedia('(prefers-color-scheme: dark)')

  constructor(private readonly content: HTMLElement) {
    this.dark.addEventListener('change', () => {
      if (this.scheme === 'auto') this.redraw()
    })
  }

  /** 'light' for an export: drawn for a white page, whatever the system's mode. */
  setScheme(scheme: DiagramScheme): void {
    if (scheme === this.scheme) return
    this.scheme = scheme
    this.redraw()
  }

  /** Draws the diagrams not drawn yet: from the cache at once, the others in turn. */
  draw(): void {
    for (const diagram of this.content.querySelectorAll<HTMLElement>(
      `.${DIAGRAM_CLASS}:not([data-drawn])`
    )) {
      const source = diagram.querySelector('code')?.textContent ?? ''
      const theme = this.theme()
      const key = `${theme}\n${source}`
      const cached = this.cache.get(key)
      const job = ++this.count
      this.jobs.set(diagram, job)
      diagram.dataset.drawn = 'pending'
      if (cached !== undefined) {
        this.remember(key, cached)
        show(diagram, cached)
        continue
      }
      this.queue = this.queue.then(() => this.drawOne(diagram, source, theme, key, job))
    }
  }

  /** Settles once every diagram asked for so far is drawn (or failed to be): for an export. */
  async whenDrawn(): Promise<void> {
    let queue: Promise<void>
    do {
      queue = this.queue
      await queue
    } while (queue !== this.queue)
  }

  private async drawOne(
    diagram: HTMLElement,
    source: string,
    theme: Theme,
    key: string,
    job: number
  ): Promise<void> {
    // Replaced while waiting its turn, or asked again in other colours: nothing to do.
    const current = (): boolean => diagram.isConnected && this.jobs.get(diagram) === job
    if (!current()) return
    try {
      const mermaid = await this.load()
      const { svg } = await mermaid.render(`asta-diagram-${job}`, source, {
        config: {
          theme,
          fontFamily: getComputedStyle(this.content).fontFamily
        }
      })
      this.remember(key, svg)
      if (current()) show(diagram, svg)
    } catch (error) {
      if (current()) showError(diagram, error)
    }
  }

  private load(): Promise<Mermaid> {
    this.mermaid ??= import('mermaid').then(({ default: mermaid }) => {
      // Strict: no scripts, no clicks calling code, labels sanitized.
      mermaid.initialize({ securityLevel: 'strict' })
      return mermaid
    })
    return this.mermaid
  }

  private theme(): Theme {
    return this.scheme === 'auto' && this.dark.matches ? 'dark' : 'default'
  }

  private remember(key: string, svg: string): void {
    this.cache.delete(key)
    this.cache.set(key, svg)
    if (this.cache.size > CACHE_SIZE) this.cache.delete(this.cache.keys().next().value!)
  }

  /** Every diagram back to its source, then drawn again in the current colours. */
  private redraw(): void {
    for (const diagram of this.content.querySelectorAll<HTMLElement>(`.${DIAGRAM_CLASS}`)) {
      reset(diagram)
    }
    this.draw()
  }
}

const PICTURE_CLASS = `${DIAGRAM_CLASS}__picture`
const ERROR_CLASS = `${DIAGRAM_CLASS}__error`

/** The picture in place of the source, which stays, hidden. */
function show(diagram: HTMLElement, svg: string): void {
  reset(diagram)
  diagram.dataset.drawn = 'true'
  const source = diagram.querySelector('pre')
  if (source) source.hidden = true
  const template = document.createElement('template')
  template.innerHTML = svg
  const picture = template.content.firstElementChild
  if (picture instanceof SVGElement) picture.classList.add(PICTURE_CLASS)
  diagram.append(template.content)
}

/** The source stays shown, with what is wrong below it. */
function showError(diagram: HTMLElement, error: unknown): void {
  reset(diagram)
  diagram.dataset.drawn = 'error'
  const message = document.createElement('p')
  message.className = ERROR_CLASS
  message.textContent = error instanceof Error ? error.message : String(error)
  diagram.append(message)
}

function reset(diagram: HTMLElement): void {
  delete diagram.dataset.drawn
  for (const added of diagram.querySelectorAll(`.${PICTURE_CLASS}, .${ERROR_CLASS}`)) {
    added.remove()
  }
  const source = diagram.querySelector('pre')
  if (source) source.hidden = false
}
