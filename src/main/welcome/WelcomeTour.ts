import { copyFile, mkdir } from 'node:fs/promises'
import { basename, join } from 'node:path'

/**
 * The welcome tour: a Markdown document shipped with the app, opened by
 * "Help: Welcome".
 *
 * The shipped file sits inside the signed app, where it must not be edited, and the
 * tour asks the reader to edit it. So the reader gets a copy in a folder of the
 * user data, beside settings.json (the tour links to it as ../settings.json), with
 * the files it shows (an image) next to it.
 */
export class WelcomeTour {
  /**
   * @param directory where the copy goes
   * @param document the shipped tour
   * @param assets files the tour refers to by their bare name ("icon.png")
   */
  constructor(
    private readonly directory: string,
    private readonly document: string,
    private readonly assets: readonly string[] = []
  ) {}

  /** Where the reader's copy is. */
  get path(): string {
    return join(this.directory, basename(this.document))
  }

  /**
   * Writes a fresh copy of the tour and its assets, replacing an earlier one, and
   * returns its path. A tour is used up as it is followed (boxes ticked, tables
   * formatted), so starting again means starting from the shipped text.
   */
  async writeFreshCopy(): Promise<string> {
    await mkdir(this.directory, { recursive: true })
    await Promise.all(
      [this.document, ...this.assets].map((file) =>
        copyFile(file, join(this.directory, basename(file)))
      )
    )
    return this.path
  }
}
