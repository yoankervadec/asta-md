import { statSync } from 'node:fs'
import { resolve } from 'node:path'

/**
 * Extracts the files to open from a command line, e.g. when Windows launches the
 * app for a double-clicked .md file. (macOS uses the `open-file` event instead.)
 */
export function filesFromArgv(argv: readonly string[], cwd: string = process.cwd()): string[] {
  return argv
    .slice(1) // the executable itself
    .filter((arg) => !arg.startsWith('-'))
    .map((arg) => resolve(cwd, arg))
    .filter((path) => {
      try {
        return statSync(path).isFile()
      } catch {
        return false
      }
    })
}
