import { DEFAULT_SETTINGS, settingsSchema, type SettingKey, type Settings } from './schema'

export interface SettingsProblem {
  readonly key: string
  readonly message: string
}

export interface ResolvedSettings {
  readonly settings: Settings
  readonly problems: readonly SettingsProblem[]
}

/** Only the keys a file sets, all valid. For layers on top of other settings. */
export interface ResolvedOverrides {
  readonly overrides: Partial<Settings>
  readonly problems: readonly SettingsProblem[]
}

/**
 * Turns raw parsed JSON into a complete, valid `Settings` object.
 *
 * Validation is per key: one bad value falls back to its default (and is reported)
 * instead of discarding the whole file. A typo in settings.json should never stop
 * the app from starting.
 */
export class SettingsResolver {
  private readonly shape = settingsSchema.shape

  resolve(raw: unknown, base: Settings = DEFAULT_SETTINGS): ResolvedSettings {
    const { overrides, problems } = this.resolveOverrides(raw)
    return { settings: { ...base, ...overrides }, problems }
  }

  /**
   * The valid values of `raw`, without defaults: what an environment's
   * settings.json changes on top of the global settings.
   */
  resolveOverrides(raw: unknown): ResolvedOverrides {
    const problems: SettingsProblem[] = []
    const overrides: Record<string, unknown> = {}

    if (raw === undefined || raw === null) return { overrides, problems }
    if (typeof raw !== 'object' || Array.isArray(raw)) {
      problems.push({ key: '', message: 'Settings must be a JSON object.' })
      return { overrides, problems }
    }

    for (const [key, value] of Object.entries(raw)) {
      if (!this.isKnownKey(key)) {
        problems.push({ key, message: 'Unknown setting.' })
        continue
      }
      const result = this.shape[key].safeParse(value)
      if (result.success) {
        overrides[key] = result.data
      } else {
        const reason = result.error.issues.map((i) => i.message).join('; ')
        problems.push({ key, message: `${reason} Ignored.` })
      }
    }
    return { overrides: overrides as Partial<Settings>, problems }
  }

  private isKnownKey(key: string): key is SettingKey {
    return Object.hasOwn(this.shape, key)
  }
}
