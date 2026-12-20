import { z } from 'zod'

/*
 * What the app remembers between launches that is not a setting: the user never
 * edits it, so it lives in its own file (state.json), not in settings.json.
 *
 * Each field falls back to its empty value on its own when it is missing or
 * invalid, so a file from an older or newer version, or a damaged one, loses
 * only what cannot be read.
 */

const boundsSchema = z.object({
  x: z.number(),
  y: z.number(),
  width: z.number().positive(),
  height: z.number().positive()
})

/** A document window, as it was when the app quit. */
const savedWindowSchema = z.object({
  path: z.string().min(1),
  bounds: boundsSchema,
  pinned: z.boolean().catch(false)
})

export const appStateSchema = z.object({
  /** The folder of the last file picked in the Open dialog. */
  lastOpenFolder: z.string().nullable().catch(null),
  /** Opened or saved files, most recent first. */
  recentFiles: z.array(z.string()).catch([]),
  /** The document windows open at the last quit, the front one last. */
  session: z.array(savedWindowSchema).catch([]),
  /** When the app last quit (ms since the epoch); null if it never did. */
  quitTime: z.number().nullable().catch(null)
})

export type AppState = z.infer<typeof appStateSchema>
export type SavedWindow = z.infer<typeof savedWindowSchema>

export const EMPTY_APP_STATE: AppState = appStateSchema.parse({})

/** Reads state.json's text. Never throws: what cannot be read starts empty. */
export function parseAppState(text: string): AppState {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return EMPTY_APP_STATE
  }
  const result = appStateSchema.safeParse(raw)
  return result.success ? result.data : EMPTY_APP_STATE
}
