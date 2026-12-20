import type { Settings } from '@shared/settings/schema'
import type { SettingsStore } from './SettingsStore'

/**
 * Turns appearance settings into CSS custom properties and data attributes on the
 * root element. Stylesheets (ours and the user's editor.css) only ever read these,
 * so a new visual setting is one line here plus its use in CSS.
 */
export class AppearanceController {
  constructor(
    settings: SettingsStore,
    private readonly root: HTMLElement = document.documentElement
  ) {
    this.apply(settings.current)
    settings.subscribe(() => this.apply(settings.current))
  }

  private apply(settings: Settings): void {
    const style = this.root.style
    style.setProperty('--editor-font-family', settings['editor.fontFamily'])
    style.setProperty('--editor-font-size', `${settings['editor.fontSize']}px`)
    style.setProperty('--editor-line-height', String(settings['editor.lineHeight']))
    style.setProperty('--editor-padding', `${settings['editor.padding']}px`)
    this.root.dataset.foldingControls = settings['editor.showFoldingControls']
  }
}
