import { BrowserWindow, ClipboardItem, Menu, app, clipboard } from 'electron'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { electronApp } from '@electron-toolkit/utils'
import { Commands } from '@shared/commands/commands'
import { isValidEnvironmentName } from '@shared/environments/environments'
import { DEFAULT_KEYBINDINGS } from '@shared/keybindings/defaults'
import { KeybindingResolver } from '@shared/keybindings/KeybindingResolver'
import { CommandService, type CommandContribution } from '../commands/CommandService'
import { FileCommands } from '../commands/FileCommands'
import { FontSizeCommands } from '../commands/FontSizeCommands'
import { HelpCommands } from '../commands/HelpCommands'
import { PreviewCommands } from '../commands/PreviewCommands'
import { SettingsCommands } from '../commands/SettingsCommands'
import { WindowCommands } from '../commands/WindowCommands'
import { ComponentCommands } from '../commands/ComponentCommands'
import { EnvironmentCommands } from '../commands/EnvironmentCommands'
import { ComponentFolder } from '../components/ComponentFolder'
import { createComponentFile } from '../components/createComponentFile'
import { ExportCommands } from '../commands/ExportCommands'
import { DocumentExporter } from '../export/DocumentExporter'
import { TextFileService } from '../documents/TextFileService'
import { EnvironmentService } from '../environments/EnvironmentService'
import { setFolderEnvironment } from '../environments/folderEnvironment'
import { IpcRouter } from '../ipc/IpcRouter'
import { LinkOpener } from '../links/LinkOpener'
import { listLinkableFiles, readLinkHeadings } from '../links/linkSuggestions'
import { ContextMenus } from '../menu/ContextMenus'
import { createPlatform } from '../platform/createPlatform'
import { DocumentResourceProtocol, readImageAsDataUrl } from '../protocols/DocumentResourceProtocol'
import { readPageFont } from '../windows/pages'
import { SettingsService } from '../settings/SettingsService'
import { AppStateStore } from '../state/AppStateStore'
import { describeRecentFile, RecentFiles } from '../state/RecentFiles'
import { UserStyleService } from '../styles/UserStyleService'
import type { DocumentWindow } from '../windows/DocumentWindow'
import { AppUpdater } from '../update/AppUpdater'
import { blockDeveloperKeys } from '../windows/blockDeveloperKeys'
import { WindowArranger } from '../windows/WindowArranger'
import { WindowManager } from '../windows/WindowManager'
import { WindowSession } from '../windows/WindowSession'
import { WelcomeTour } from '../welcome/WelcomeTour'
import welcomeDocument from '../../../resources/welcome/Welcome.md?asset'
import appIcon from '../../../resources/icon.png?asset'
import { filesFromArgv } from './CommandLine'

const APP_ID = 'md.asta.app'

/**
 * The main process's composition root: creates every service, wires them together
 * and reacts to application lifecycle events. This is the only place that knows
 * about all the pieces; everything else receives what it needs in its constructor.
 */
export class AstaApp {
  private readonly platform = createPlatform()
  private readonly files = new TextFileService()
  private readonly commands = new CommandService()
  private readonly arranger = new WindowArranger(this.platform)
  private readonly exporter = new DocumentExporter(this.platform)
  private settings!: SettingsService
  private styles!: UserStyleService
  private environments!: EnvironmentService
  private components!: ComponentFolder
  private state!: AppStateStore
  private recentFiles!: RecentFiles
  private windows!: WindowManager
  private session!: WindowSession

  private ready = false
  /** Files asked for (Finder, Dock, command line) before the app was ready. */
  private readonly pendingPaths: string[] = []
  /** Set while a quit is in progress, so closing the last dirty window resumes it. */
  private quitting = false

  start(): void {
    if (!app.requestSingleInstanceLock()) {
      // Another instance is running; it receives our arguments via 'second-instance'.
      app.quit()
      return
    }

    // Must be registered before 'ready': macOS sends it at launch for a double-clicked file.
    app.on('open-file', (event, path) => {
      event.preventDefault()
      this.open(path)
    })
    app.on('second-instance', (_event, argv, workingDirectory) => {
      for (const path of filesFromArgv(argv, workingDirectory)) this.open(path)
    })
    app.on('before-quit', () => {
      // A quit resumed after a "save changes?" prompt starts again with one
      // window fewer: remember the windows as they were when the quit began.
      if (this.ready && !this.quitting) this.session.save()
      this.quitting = true
    })
    // Every window is closed: the quit can no longer be cancelled.
    app.on('will-quit', () => {
      if (!this.ready) return
      this.session.recordQuit()
      this.state.flush()
    })
    app.on('window-all-closed', () => {
      if (this.platform.quitsWhenAllWindowsClosed) app.quit()
    })
    app.on('activate', () => {
      // Dock icon clicked with no window open.
      if (this.ready && this.windows.count === 0) this.windows.createUntitled()
    })

    // Schemes must be declared before 'ready'.
    DocumentResourceProtocol.registerScheme()
    void app.whenReady().then(() => this.onReady())
  }

  private async onReady(): Promise<void> {
    electronApp.setAppUserModelId(APP_ID)
    // F12 toggles DevTools in development; Cmd/Ctrl+R reload is disabled in production.
    // zoom: true stops the helper from discarding Cmd+- and Cmd+Shift+= (its guard
    // against Electron's page zoom): they are Asta's font size keys. Asta's menu has
    // no zoom roles, so the page itself never zooms.
    const contextMenus = new ContextMenus(
      this.platform.createContextMenuBuilder(),
      async (webContents, word) =>
        (await this.windows
          .fromWebContents(webContents)
          ?.renderer.request('spelling:suggestions', word)) ?? []
    )
    app.on('browser-window-created', (_event, window) => {
      blockDeveloperKeys(window)
      contextMenus.attach(window)
    })
    DocumentResourceProtocol.handle()

    const userData = app.getPath('userData')
    this.settings = new SettingsService(join(userData, 'settings.json'))
    this.styles = new UserStyleService(userData)
    this.environments = new EnvironmentService(join(userData, 'environments'))
    this.components = new ComponentFolder(join(userData, 'components'), 'components', true)
    this.state = new AppStateStore(join(userData, 'state.json'))
    // The OS keeps its own list too: Dock menu and Open Recent, jump list on Windows.
    this.recentFiles = new RecentFiles(this.state, (path) => app.addRecentDocument(path))
    await Promise.all([
      this.settings.initialize(),
      this.styles.initialize(),
      this.components.initialize(),
      this.state.initialize()
    ])

    this.windows = new WindowManager({
      platform: this.platform,
      files: this.files,
      settings: this.settings,
      styles: this.styles,
      environments: this.environments,
      components: this.components,
      recentFiles: this.recentFiles,
      arranger: this.arranger,
      state: this.state
    })
    this.windows.onDidCreateWindow((window) => this.watchWindow(window))
    this.session = new WindowSession({
      windows: this.windows,
      state: this.state,
      settings: this.settings
    })

    this.registerIpc()
    this.registerCommands([
      new FileCommands(this.windows),
      new WindowCommands(this.arranger),
      new PreviewCommands(),
      new ExportCommands(this.exporter),
      new SettingsCommands(this.windows, this.settings, this.styles),
      new FontSizeCommands(this.windows, this.settings),
      new EnvironmentCommands(this.windows, this.environments),
      new ComponentCommands(this.components),
      new HelpCommands(
        this.windows,
        new WelcomeTour(join(userData, 'welcome'), welcomeDocument, [appIcon]),
        new AppUpdater()
      )
    ])
    this.installMenu()

    // Ready only once the first windows exist: macOS sends 'activate' at launch,
    // which would otherwise add a blank window while they are being opened.
    await this.openFirstWindows()
    this.ready = true
  }

  /**
   * The last session's windows (if the app quit recently enough), then the files
   * the app was launched with (Finder, command line), in front; else a blank one.
   */
  private async openFirstWindows(): Promise<void> {
    const restored = await this.session.restore()
    this.pendingPaths.push(...filesFromArgv(process.argv))
    let openedFiles = false
    // Finder may still send files while these open.
    while (this.pendingPaths.length > 0) {
      for (const path of this.pendingPaths.splice(0)) await this.windows.openFile(path)
      openedFiles = true
    }
    if (!openedFiles) restored.at(-1)?.focusWhenShown()
    if (this.windows.count === 0) this.windows.createUntitled()
  }

  private open(path: string): void {
    if (this.ready) void this.windows.openFile(path)
    else this.pendingPaths.push(path)
  }

  private registerIpc(): void {
    const router = new IpcRouter(this.windows, this.exporter)
    router.handle('window:getInitialState', (window) => window.getInitialState())
    router.handle('document:save', (window, snapshot, options) =>
      window.save(snapshot, options.saveAs)
    )
    router.handle('document:setDirty', (window, dirty) => window.setDirty(dirty))
    router.handle('document:setEnvironment', (window, name) =>
      window.environment.setDocumentName(name)
    )
    router.handle('components:open', async (window, name) => {
      const path = window.environment.componentPath(name)
      if (!path) return false
      await this.windows.openFile(path)
      return true
    })
    router.handle('components:create', async (window, { name, language, scope }) => {
      const directory =
        scope === 'global'
          ? this.components.directory
          : window.environment.environmentComponentsPath
      if (!directory) throw new Error('This document has no environment to add a component to')
      await this.windows.openFile(await createComponentFile(directory, name, language))
    })
    router.handle('environment:list', () => this.environments.list())
    router.handle('environment:create', async (_window, name) => {
      await this.environments.create(name)
      // Windows already naming it were showing it as missing.
      await Promise.all(this.windows.all().map((w) => w.environment.refresh()))
    })
    router.handle('environment:setFolderDefault', async (window, name) => {
      if (!window.path) throw new Error('Save the document before setting its folder default.')
      if (name !== null && !isValidEnvironmentName(name)) {
        throw new Error(`Invalid environment name: ${name}`)
      }
      await setFolderEnvironment(dirname(window.path), name)
      // Every window in that folder or below may follow the new default.
      await Promise.all(this.windows.all().map((w) => w.environment.refresh()))
    })
    router.handle('recent:list', async (window) => {
      const current = window.path && resolve(window.path)
      const home = homedir()
      return (await this.recentFiles.list())
        .filter((path) => path !== current)
        .map((path) => describeRecentFile(path, home))
    })
    router.handle('recent:open', (window, path) => this.windows.openInWindow(window, path))
    const links = new LinkOpener({ openFile: (path) => this.windows.openFile(path) })
    router.handle('link:open', (window, href) => links.open(href, window))
    router.handle('links:listFiles', (window) =>
      window.path ? listLinkableFiles(dirname(window.path), window.path) : []
    )
    router.handle('links:headings', (window, path) => {
      if (isAbsolute(path)) return readLinkHeadings(path)
      return window.path ? readLinkHeadings(resolve(dirname(window.path), path)) : null
    })
    router.handle('image:save', (window, image) => window.saveImage(image))
    router.handle('clipboard:readImage', (_window, url) => readImageAsDataUrl(url))
    router.handle('clipboard:addImages', async (_window, text, html) => {
      if ((await clipboard.readText()) !== text) return
      // As the page's own copy writes it: without a charset, other apps may not read UTF-8.
      const item = new ClipboardItem({
        'text/plain': text,
        'text/html': `<meta charset="utf-8">${html}`
      })
      await clipboard.write([item])
    })
    router.handlePreview('preview:openLink', async (preview, href) => {
      const document = this.windows.targetOf(preview.browserWindow)?.document
      if (document) await links.open(href, document)
    })
    router.handle('command:execute', (window, id) =>
      this.commands.execute(id, { window, surface: window })
    )
    router.handle('preview:setText', (window, { text, scroll, cursor }) =>
      window.preview?.setText(text, scroll, cursor)
    )
    router.handle('preview:setScroll', (window, scroll) => window.preview?.setScroll(scroll))
    router.handle('preview:setCursor', (window, line) => window.preview?.setCursor(line))
    router.handlePreviewPage('preview:getInitialState', (page) => page.initialState)
    router.handleExportPage('preview:readImage', (_page, url) => readImageAsDataUrl(url))
    router.handleExportPage('preview:readFont', (_page, url) => readPageFont(url))
    router.handleExportPage('preview:exported', (page, html) => page.finish(html))
    router.handlePreview('preview:executeCommand', async (preview, id) => {
      const document = this.windows.targetOf(preview.browserWindow)?.document
      await this.commands.execute(id, { window: document, surface: preview })
    })
    router.handlePreview('preview:didScroll', (preview, scroll) => preview.reportScroll(scroll))
    router.handlePreview('preview:revealInEditor', (preview, target) =>
      preview.requestReveal(target)
    )
    router.handlePreview('preview:setTask', (preview, toggle) => preview.requestTask(toggle))
  }

  private registerCommands(contributions: readonly CommandContribution[]): void {
    for (const contribution of contributions) contribution.register(this.commands)
  }

  private installMenu(): void {
    const keybindings = new KeybindingResolver(DEFAULT_KEYBINDINGS, this.platform.os)
    const builder = this.platform.createMenuBuilder({
      commands: this.commands,
      windows: this.windows,
      keybindings
    })
    Menu.setApplicationMenu(builder.build())
    app.on('browser-window-focus', () => this.syncMenuState())
  }

  /**
   * Reflect the focused window's state in checkable menu items. The pin is the
   * focused window's own, be it a document or a preview.
   */
  private syncMenuState(): void {
    const item = Menu.getApplicationMenu()?.getMenuItemById(Commands.toggleAlwaysOnTop.id)
    if (item) item.checked = this.windows.focusedTarget()?.surface.pin.pinned ?? false
  }

  private watchWindow(window: DocumentWindow): void {
    window.onDidChangePin((surface) => {
      if (BrowserWindow.getFocusedWindow() === surface.browserWindow) this.syncMenuState()
    })
    // The user cancelled a "save changes?" prompt: abandon the quit.
    window.onDidCancelClose(() => {
      this.quitting = false
    })
    // A dirty window was dealt with during a quit: carry on with the others.
    window.onDidConfirmClose(() => {
      if (this.quitting) setImmediate(() => app.quit())
    })
  }
}
