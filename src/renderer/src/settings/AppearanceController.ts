import { uiScale } from '@shared/settings/fontSize'
import type { Settings } from '@shared/settings/schema'
import type { DocumentEnvironment } from '../environment/DocumentEnvironment'
import type { SettingsStore } from './SettingsStore'

/**
 * Turns appearance settings into CSS custom properties and data attributes on the
 * root element. Stylesheets (ours and the user's editor.css) only ever read these,
 * so a new visual setting is one line here plus its use in CSS.
 *
 * Also names the document's environment (`data-environment="lecture"`), so the
 * global editor.css can style environments too.
 */
export class AppearanceController {
  constructor(
    settings: SettingsStore,
    environment: DocumentEnvironment,
    private readonly root: HTMLElement = document.documentElement
  ) {
    this.apply(settings.current)
    settings.subscribe(() => this.apply(settings.current))
    this.applyEnvironment(environment.current.name)
    environment.subscribe(() => this.applyEnvironment(environment.current.name))
  }

  private applyEnvironment(name: string | null): void {
    if (name) this.root.dataset.environment = name
    else delete this.root.dataset.environment
  }

  private apply(settings: Settings): void {
    const style = this.root.style
    style.setProperty('--editor-font-family', settings['editor.fontFamily'])
    style.setProperty('--editor-font-size', `${settings['editor.fontSize']}px`)
    // The bars and the command bar scale with the text (see fontSize.ts).
    style.setProperty('--ui-scale', String(uiScale(settings['editor.fontSize'])))
    style.setProperty('--editor-line-height', String(settings['editor.lineHeight']))
    style.setProperty('--editor-padding', `${settings['editor.padding']}px`)
    const maxWidth = settings['editor.maxWidth']
    style.setProperty(
      '--editor-max-width',
      // Text plus the padding on both sides. "none" cannot go in calc(), so no
      // limit is a width no window reaches.
      maxWidth > 0 ? `calc(${maxWidth}ch + 2 * var(--editor-padding))` : '100000px'
    )
    this.root.dataset.foldingControls = settings['editor.showFoldingControls']
    this.root.dataset.accent = settings['workbench.accentColor']
  }
}
