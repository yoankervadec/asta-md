import { randomBytes } from 'node:crypto'
import { readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'

/**
 * Reads and writes text files. All disk access for documents goes through here, so
 * features like encoding detection or external-change detection have one home.
 */
export class TextFileService {
  async read(filePath: string): Promise<string> {
    return readFile(filePath, 'utf8')
  }

  /**
   * Writes to a temporary file next to the target, then renames it over the target.
   * A crash or a full disk mid-write leaves the original file intact instead of
   * half-written.
   */
  async writeAtomic(filePath: string, content: string): Promise<void> {
    const temp = join(
      dirname(filePath),
      `.${basename(filePath)}.${randomBytes(4).toString('hex')}.tmp`
    )
    try {
      const mode = await this.existingMode(filePath)
      await writeFile(temp, content, { encoding: 'utf8', mode })
      await rename(temp, filePath)
    } catch (error) {
      await rm(temp, { force: true })
      throw error
    }
  }

  /** Keep the permissions of a file we overwrite. */
  private async existingMode(filePath: string): Promise<number | undefined> {
    try {
      return (await stat(filePath)).mode
    } catch {
      return undefined
    }
  }
}
