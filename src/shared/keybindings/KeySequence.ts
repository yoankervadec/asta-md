/**
 * Parses VS Code style key strings ("cmd+shift+s", "cmd+k cmd+0") and converts
 * them to the formats other parts of the app need (Electron menu accelerators now,
 * CodeMirror key names later).
 */

export type OperatingSystem = 'mac' | 'windows' | 'linux'

export interface Modifiers {
  readonly ctrl: boolean
  readonly shift: boolean
  readonly alt: boolean
  /** Cmd on macOS, the Windows key elsewhere. */
  readonly meta: boolean
}

const MODIFIER_ALIASES: Record<string, keyof Modifiers> = {
  ctrl: 'ctrl',
  shift: 'shift',
  alt: 'alt',
  option: 'alt',
  cmd: 'meta',
  meta: 'meta',
  win: 'meta'
}

/** VS Code key name -> Electron accelerator key name, for keys whose names differ. */
const ELECTRON_KEY_NAMES: Record<string, string> = {
  up: 'Up',
  down: 'Down',
  left: 'Left',
  right: 'Right',
  enter: 'Enter',
  escape: 'Escape',
  backspace: 'Backspace',
  delete: 'Delete',
  tab: 'Tab',
  space: 'Space',
  home: 'Home',
  end: 'End',
  pageup: 'PageUp',
  pagedown: 'PageDown'
}

/** VS Code key name -> label shown in the UI, for keys whose label differs. */
const MAC_KEY_LABELS: Record<string, string> = {
  up: '\u2191',
  down: '\u2193',
  left: '\u2190',
  right: '\u2192',
  enter: '\u21a9',
  escape: '\u238b',
  backspace: '\u232b',
  delete: '\u2326',
  tab: '\u21e5',
  space: 'Space',
  pageup: 'PgUp',
  pagedown: 'PgDn'
}

const OTHER_KEY_LABELS: Record<string, string> = {
  ...ELECTRON_KEY_NAMES,
  escape: 'Esc',
  pageup: 'PgUp',
  pagedown: 'PgDn'
}

/** VS Code key name -> CodeMirror key name, for keys whose names differ. */
const CODEMIRROR_KEY_NAMES: Record<string, string> = {
  up: 'ArrowUp',
  down: 'ArrowDown',
  left: 'ArrowLeft',
  right: 'ArrowRight',
  enter: 'Enter',
  escape: 'Escape',
  backspace: 'Backspace',
  delete: 'Delete',
  tab: 'Tab',
  space: 'Space',
  home: 'Home',
  end: 'End',
  pageup: 'PageUp',
  pagedown: 'PageDown'
}

/** One key press with its modifiers, e.g. "cmd+shift+s". */
export class KeyChord {
  constructor(
    readonly modifiers: Modifiers,
    /** Lower-case VS Code key name: "s", "up", "[", "f5"... */
    readonly key: string
  ) {}

  static parse(text: string): KeyChord {
    const parts = text
      .trim()
      .toLowerCase()
      .split('+')
      .map((p) => p.trim())
    // "cmd++" means the plus key: splitting leaves two empty strings at the end.
    if (parts.length >= 2 && parts.at(-1) === '' && parts.at(-2) === '') {
      parts.splice(-2, 2, '+')
    }
    const key = parts.pop()
    if (!key) throw new Error(`Invalid key chord: "${text}"`)

    const modifiers = { ctrl: false, shift: false, alt: false, meta: false }
    for (const part of parts) {
      const modifier = MODIFIER_ALIASES[part]
      if (!modifier) throw new Error(`Unknown modifier "${part}" in "${text}"`)
      modifiers[modifier] = true
    }
    return new KeyChord(modifiers, key)
  }

  /** Electron accelerator, e.g. "Command+Shift+S". */
  toAccelerator(os: OperatingSystem): string {
    const parts: string[] = []
    if (this.modifiers.ctrl) parts.push('Control')
    if (this.modifiers.alt) parts.push(os === 'mac' ? 'Option' : 'Alt')
    if (this.modifiers.shift) parts.push('Shift')
    if (this.modifiers.meta) parts.push(os === 'mac' ? 'Command' : 'Super')
    parts.push(ELECTRON_KEY_NAMES[this.key] ?? this.key.toUpperCase())
    return parts.join('+')
  }

  /** Label for the UI: "\u21e7\u2318P" on macOS, "Ctrl+Shift+P" elsewhere. */
  toLabel(os: OperatingSystem): string {
    const m = this.modifiers
    if (os === 'mac') {
      const key = MAC_KEY_LABELS[this.key] ?? this.key.toUpperCase()
      // macOS order: Control, Option, Shift, Command.
      return [m.ctrl && '\u2303', m.alt && '\u2325', m.shift && '\u21e7', m.meta && '\u2318', key]
        .filter(Boolean)
        .join('')
    }
    const key = OTHER_KEY_LABELS[this.key] ?? this.key.toUpperCase()
    return [m.ctrl && 'Ctrl', m.alt && 'Alt', m.shift && 'Shift', m.meta && 'Win', key]
      .filter(Boolean)
      .join('+')
  }

  /**
   * CodeMirror key name, e.g. "Shift-Meta-s". Modifiers are explicit (never "Mod")
   * because the rule already says which key to use on which OS.
   */
  toCodeMirror(): string {
    const m = this.modifiers
    const key =
      CODEMIRROR_KEY_NAMES[this.key] ??
      (/^f\d+$/.test(this.key) ? this.key.toUpperCase() : this.key)
    return [m.ctrl && 'Ctrl', m.alt && 'Alt', m.shift && 'Shift', m.meta && 'Meta', key]
      .filter(Boolean)
      .join('-')
  }

  toString(): string {
    const m = this.modifiers
    return [m.ctrl && 'ctrl', m.shift && 'shift', m.alt && 'alt', m.meta && 'cmd', this.key]
      .filter(Boolean)
      .join('+')
  }
}

/** One or more chords pressed one after another, e.g. "cmd+k cmd+0". */
export class KeySequence {
  constructor(readonly chords: readonly KeyChord[]) {}

  static parse(text: string): KeySequence {
    const chords = text.trim().split(/\s+/).filter(Boolean).map(KeyChord.parse)
    if (chords.length === 0) throw new Error('Empty key sequence')
    return new KeySequence(chords)
  }

  get isChord(): boolean {
    return this.chords.length > 1
  }

  /**
   * Electron menus only support single key presses, so a multi-chord sequence has
   * no accelerator: the menu item shows no shortcut and the renderer handles it.
   */
  toAccelerator(os: OperatingSystem): string | undefined {
    return this.isChord ? undefined : this.chords[0].toAccelerator(os)
  }

  /** Label for the UI, chords separated by a space: "\u2318K \u23180". */
  toLabel(os: OperatingSystem): string {
    return this.chords.map((c) => c.toLabel(os)).join(' ')
  }

  /** CodeMirror supports sequences natively: chords separated by spaces. */
  toCodeMirror(): string {
    return this.chords.map((c) => c.toCodeMirror()).join(' ')
  }

  toString(): string {
    return this.chords.map((c) => c.toString()).join(' ')
  }
}
