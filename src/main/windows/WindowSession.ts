import { screen } from 'electron'
import { stat } from 'node:fs/promises'
import type { SettingsService } from '../settings/SettingsService'
import type { AppStateStore } from '../state/AppStateStore'
import type { SavedWindow } from '../state/appState'
import type { DocumentWindow } from './DocumentWindow'
import { fitOnScreen } from './windowLayout'
import type { WindowManager } from './WindowManager'

export interface WindowSessionDeps {
  readonly windows: WindowManager
  readonly state: AppStateStore
  readonly settings: SettingsService
}

/**
 * The document windows open when the app quits, reopened at the next launch if
 * it comes soon enough (`window.restoreWindowsWithin`). Each one comes back with
 * its file, place, size and pin. Never-saved documents and previews are not
 * kept.
 */
export class WindowSession {
  constructor(private readonly deps: WindowSessionDeps) {}

  /** Remembers the windows open now. Called as a quit starts, before any closes. */
  save(): void {
    const { windows } = this.deps
    const front = windows.focused()
    // The front window goes last, so it is opened last and ends up in front.
    const ordered = [...windows.all().filter((w) => w !== front), ...(front ? [front] : [])]
    const session = ordered.flatMap((w) => w.sessionEntry ?? [])
    this.deps.state.update({ session })
  }

  /** Called once the app is really quitting (no window cancelled it). */
  recordQuit(now = Date.now()): void {
    this.deps.state.update({ quitTime: now })
  }

  /**
   * Reopens the last session's windows if the app quit recently enough. Files
   * that are gone are skipped. Returns the windows opened, the front one last.
   */
  async restore(now = Date.now()): Promise<DocumentWindow[]> {
    const { state, settings, windows } = this.deps
    const { quitTime, session } = state.current
    if (!shouldRestore(quitTime, now, settings.settings['window.restoreWindowsWithin'])) return []

    const workAreas = screen.getAllDisplays().map((display) => display.workArea)
    const opened: DocumentWindow[] = []
    for (const saved of await existing(session)) {
      const window = await windows.openFile(saved.path, {
        bounds: fitOnScreen(saved.bounds, workAreas),
        alwaysOnTop: saved.pinned
      })
      if (window) opened.push(window)
    }
    return opened
  }
}

/**
 * True when the last session should come back: the app quit (a crash records
 * no quit time) less than `withinMinutes` ago. 0 minutes means never.
 */
export function shouldRestore(
  quitTime: number | null,
  now: number,
  withinMinutes: number
): boolean {
  if (quitTime === null || withinMinutes <= 0) return false
  const elapsed = now - quitTime
  return elapsed >= 0 && elapsed < withinMinutes * 60_000
}

async function existing(session: readonly SavedWindow[]): Promise<SavedWindow[]> {
  const found = await Promise.all(
    session.map((saved) =>
      stat(saved.path).then(
        (stats) => stats.isFile(),
        () => false
      )
    )
  )
  return session.filter((_saved, i) => found[i])
}
