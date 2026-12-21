import { app, dialog, type BrowserWindow, type MessageBoxOptions } from 'electron'
import { autoUpdater, type UpdateInfo } from 'electron-updater'

/**
 * Check for Updates: asks GitHub for the latest release (the `publish` entry in
 * electron-builder.yml, written into the app as app-update.yml), downloads it if it
 * is newer, then offers to restart. Declined, the update installs when Asta quits.
 *
 * Only on demand: nothing is checked at launch. The answers are native message
 * boxes, as Asta's other questions are. Only the installed app can update itself:
 * `npm run dev` has no release to compare with.
 */
export class AppUpdater {
  private busy = false

  constructor() {
    autoUpdater.autoDownload = false
    autoUpdater.autoInstallOnAppQuit = true
  }

  async check(window: BrowserWindow | undefined): Promise<void> {
    if (!app.isPackaged) {
      await this.tell(window, 'Updates are checked only in the installed app.')
      return
    }
    // A second click while downloading would start the download again.
    if (this.busy) return
    this.busy = true
    try {
      const result = await autoUpdater.checkForUpdates()
      if (!result?.isUpdateAvailable) {
        await this.tell(window, `Asta ${app.getVersion()} is the latest version.`)
        return
      }
      const info = await this.download()
      const { response } = await this.show(window, {
        type: 'info',
        message: `Asta ${info.version} has been downloaded.`,
        detail: 'Restart now to install it, or it installs the next time you quit Asta.',
        buttons: ['Restart Now', 'Later'],
        defaultId: 0,
        cancelId: 1
      })
      if (response === 0) autoUpdater.quitAndInstall()
    } catch (error) {
      await this.show(window, {
        type: 'error',
        message: 'Could not check for updates.',
        detail: error instanceof Error ? error.message : String(error)
      })
    } finally {
      this.busy = false
    }
  }

  /**
   * Resolves once the update is ready to install. On macOS, that is after
   * Squirrel has taken in the downloaded file, which `downloadUpdate` does not
   * wait for: hence the event.
   */
  private async download(): Promise<UpdateInfo> {
    let onDownloaded: (info: UpdateInfo) => void = () => {}
    let onError: (error: Error) => void = () => {}
    const ready = new Promise<UpdateInfo>((resolve, reject) => {
      onDownloaded = resolve
      onError = reject
    })
    autoUpdater.once('update-downloaded', onDownloaded)
    autoUpdater.once('error', onError)
    try {
      await autoUpdater.downloadUpdate()
      return await ready
    } finally {
      autoUpdater.off('update-downloaded', onDownloaded)
      autoUpdater.off('error', onError)
    }
  }

  private async tell(window: BrowserWindow | undefined, message: string): Promise<void> {
    await this.show(window, { type: 'info', message })
  }

  private show(
    window: BrowserWindow | undefined,
    options: MessageBoxOptions
  ): Promise<Electron.MessageBoxReturnValue> {
    return window ? dialog.showMessageBox(window, options) : dialog.showMessageBox(options)
  }
}
