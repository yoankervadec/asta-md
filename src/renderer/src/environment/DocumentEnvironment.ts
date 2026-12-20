import { ENVIRONMENT_KEY } from '@shared/environments/environments'
import type { AstaBridge } from '@shared/ipc/bridge'
import type { EnvironmentInfo } from '@shared/ipc/contract'
import { readFrontMatterValue, setFrontMatterValue } from '@shared/markdown/frontMatter'
import { Store } from '../base/Store'
import type { EditorController } from '../editor/EditorController'

/** Typing pause before a changed `env:` is applied, so "lec" never loads. */
const REPORT_DELAY = 400

/**
 * The document's environment, as the window shows it (footer, CSS attribute).
 *
 * The main process decides the environment and the settings that follow from it;
 * this class tells it when the `env:` line of the front matter changes, and
 * writes that line when the user picks another environment.
 */
export class DocumentEnvironment extends Store<EnvironmentInfo> {
  /** The front matter value main last heard about. */
  private reported: string | null
  private reportTimer: ReturnType<typeof setTimeout> | undefined

  constructor(
    private readonly bridge: AstaBridge,
    private readonly editor: EditorController,
    initial: EnvironmentInfo
  ) {
    super(initial)
    this.reported = this.readFrontMatter()
    editor.onDidChangeDocument(() => {
      clearTimeout(this.reportTimer)
      this.reportTimer = setTimeout(() => this.report(), REPORT_DELAY)
    })
    bridge.on('environment:changed', (info) => this.update(info))
  }

  /**
   * Another document replaced this one in the editor. Main read its front
   * matter itself, so there is nothing to report.
   */
  reset(): void {
    clearTimeout(this.reportTimer)
    this.reported = this.readFrontMatter()
  }

  /** Names of the environments that exist. */
  list(): Promise<string[]> {
    return this.bridge.invoke('environment:list')
  }

  create(name: string): Promise<void> {
    return this.bridge.invoke('environment:create', name)
  }

  /**
   * Sets (null: removes) the default environment of the document's folder. Main
   * writes `.asta.json` and sends the new environment back if it changed.
   */
  setFolderDefault(name: string | null): Promise<void> {
    return this.bridge.invoke('environment:setFolderDefault', name)
  }

  /**
   * Sets (or, with null, removes) `env:` in the front matter, as one undoable
   * edit, and applies it right away.
   */
  setInFrontMatter(name: string | null): void {
    const change = setFrontMatterValue(this.editor.document.toString(), ENVIRONMENT_KEY, name)
    if (change) this.editor.apply({ changes: change })
    clearTimeout(this.reportTimer)
    this.report()
  }

  private readFrontMatter(): string | null {
    return readFrontMatterValue(this.editor.document.toString(), ENVIRONMENT_KEY) ?? null
  }

  private report(): void {
    const name = this.readFrontMatter()
    if (name === this.reported) return
    this.reported = name
    void this.bridge.invoke('document:setEnvironment', name)
  }
}
