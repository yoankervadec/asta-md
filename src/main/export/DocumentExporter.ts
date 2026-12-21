import { BrowserWindow, app, dialog, type WebContents } from 'electron'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { basename, dirname, extname, join } from 'node:path'
import type { PageExportOptions } from '@shared/ipc/contract'
import type { Settings } from '@shared/settings/schema'
import type { Platform } from '../platform/Platform'
import type { DocumentWindow } from '../windows/DocumentWindow'
import { previewAppearance } from '../windows/PreviewWindow'
import { ExportPage } from './ExportPage'

type Format = 'html' | 'pdf'

const FORMATS: Record<
  Format,
  { readonly filter: Electron.FileFilter; readonly options: PageExportOptions }
> = {
  // Read on screens: light or dark, as the reader's system prefers.
  html: { filter: { name: 'HTML', extensions: ['html'] }, options: { colorScheme: 'auto' } },
  pdf: { filter: { name: 'PDF', extensions: ['pdf'] }, options: { colorScheme: 'light' } }
}

/** Around the text on each page, in inches. */
const PDF_MARGIN = 0.75

/**
 * Export as HTML and Export as PDF. Both start from one standalone page, made
 * by the preview page itself (ExportPage), so an export looks like the
 * preview: HTML writes that page; PDF prints it.
 */
export class DocumentExporter {
  /** Pages rendering now, to route their messages (IpcRouter). */
  private readonly pages = new Set<ExportPage>()

  constructor(private readonly platform: Platform) {}

  pageFromWebContents(webContents: WebContents): ExportPage | undefined {
    for (const page of this.pages) if (page.webContents === webContents) return page
    return undefined
  }

  /** Asks where, then writes the document there. Markdown documents only. */
  async export(window: DocumentWindow, format: Format): Promise<void> {
    if (window.language !== 'markdown') return
    const path = await this.askPath(window, format)
    if (!path) return
    try {
      const html = await this.render(window, FORMATS[format].options)
      if (format === 'html') await writeFile(path, html)
      else await writeFile(path, await printToPdf(html, window.environment.settings))
    } catch (error) {
      await dialog.showMessageBox(window.browserWindow, {
        type: 'error',
        message: `"${window.displayName}" could not be exported.`,
        detail: error instanceof Error ? error.message : String(error)
      })
    }
  }

  private async askPath(window: DocumentWindow, format: Format): Promise<string | null> {
    const name = `${basename(window.displayName, extname(window.displayName))}.${format}`
    const folder = window.path ? dirname(window.path) : app.getPath('documents')
    const { canceled, filePath } = await dialog.showSaveDialog(window.browserWindow, {
      defaultPath: join(folder, name),
      filters: [FORMATS[format].filter]
    })
    return canceled || !filePath ? null : filePath
  }

  /** The document as a standalone page, with its text as it is now (saved or not). */
  private async render(window: DocumentWindow, options: PageExportOptions): Promise<string> {
    const environment = window.environment
    const page = new ExportPage({
      os: this.platform.os,
      document: window.info,
      text: await window.renderer.request('document:getText'),
      scroll: null,
      cursor: null,
      styles: environment.previewStyles,
      components: environment.components,
      environment: environment.name,
      pinned: false,
      math: environment.settings['markdown.math.enabled'],
      appearance: previewAppearance(environment.settings),
      export: options
    })
    this.pages.add(page)
    try {
      return await page.html
    } finally {
      this.pages.delete(page)
    }
  }
}

/**
 * Prints a standalone page (images embedded, no scripts) to PDF, from a hidden
 * window. The page goes through a file: a data: URL that large may not load.
 */
async function printToPdf(html: string, settings: Settings): Promise<Buffer> {
  const folder = await mkdtemp(join(app.getPath('temp'), 'asta-export-'))
  const window = new BrowserWindow({
    show: false,
    webPreferences: { sandbox: true, javascript: false, spellcheck: false }
  })
  try {
    const file = join(folder, 'page.html')
    await writeFile(file, html)
    await window.loadFile(file)
    return await window.webContents.printToPDF({
      pageSize: settings['markdown.export.pdf.pageSize'],
      printBackground: true,
      margins: { top: PDF_MARGIN, bottom: PDF_MARGIN, left: PDF_MARGIN, right: PDF_MARGIN }
    })
  } finally {
    window.destroy()
    await rm(folder, { recursive: true, force: true })
  }
}
