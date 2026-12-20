import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { Emitter } from '@shared/events/Emitter'
import { DEFAULT_SETTINGS, type Settings } from '@shared/settings/schema'
import { WindowEnvironment, type WindowEnvironmentDeps } from './WindowEnvironment'

/** Global settings that can be changed as if settings.json were saved. */
class FakeSettings {
  private readonly didChange = new Emitter<Settings>()
  readonly onDidChange = this.didChange.event
  settings: Settings = DEFAULT_SETTINGS

  save(values: Partial<Settings>): void {
    this.settings = { ...this.settings, ...values }
    this.didChange.fire(this.settings)
  }
}

function windowEnvironment(): { environment: WindowEnvironment; settings: FakeSettings } {
  const settings = new FakeSettings()
  const quiet = { onDidChange: new Emitter<void>().event }
  const deps = {
    settings,
    styles: quiet,
    components: quiet,
    environments: { get: () => Promise.resolve(undefined) }
  } as unknown as WindowEnvironmentDeps
  return { environment: new WindowEnvironment(deps, null, ''), settings }
}

describe('WindowEnvironment window overrides', () => {
  it('win over the settings files, until removed', () => {
    const { environment } = windowEnvironment()
    environment.setWindowOverride('editor.fontSize', 20)
    expect(environment.settings['editor.fontSize']).toBe(20)
    environment.setWindowOverride('editor.fontSize', undefined)
    expect(environment.settings['editor.fontSize']).toBe(DEFAULT_SETTINGS['editor.fontSize'])
  })

  it('survive changes to other settings', () => {
    const { environment, settings } = windowEnvironment()
    environment.setWindowOverride('editor.fontSize', 20)
    settings.save({ 'window.opacity': 0.8 })
    expect(environment.settings['editor.fontSize']).toBe(20)
    expect(environment.settings['window.opacity']).toBe(0.8)
  })

  it('give way when the setting itself changes in a settings file', () => {
    const { environment, settings } = windowEnvironment()
    environment.setWindowOverride('editor.fontSize', 20)
    settings.save({ 'editor.fontSize': 16 })
    expect(environment.settings['editor.fontSize']).toBe(16)
  })
})

describe('WindowEnvironment.setDocument', () => {
  it("follows the new document's front matter, and keeps the window's own values", async () => {
    const { environment } = windowEnvironment()
    environment.setWindowOverride('editor.fontSize', 20)
    const folder = tmpdir()

    await environment.setDocument(join(folder, 'a.md'), '---\nenv: journal\n---\n# A')
    expect(environment.info).toMatchObject({ name: 'journal', source: 'document' })

    await environment.setDocument(join(folder, 'b.md'), '# B')
    expect(environment.info.name).toBeNull()
    expect(environment.settings['editor.fontSize']).toBe(20)
  })
})
