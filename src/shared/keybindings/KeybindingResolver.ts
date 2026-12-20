import type { CommandId } from '../commands/commands'
import type { KeybindingRule } from './defaults'
import { KeySequence, type OperatingSystem } from './KeySequence'

/** The key string a rule uses on the given OS. */
export function keyForPlatform(rule: KeybindingRule, os: OperatingSystem): string {
  return os === 'mac' && rule.mac ? rule.mac : rule.key
}

/**
 * Answers "which keys run this command on this OS?" from a list of rules.
 * Later phases will feed it user rules (appended after the defaults, and able to
 * remove a default with "-command", as in VS Code).
 */
export class KeybindingResolver {
  private readonly byCommand = new Map<CommandId, KeySequence[]>()

  constructor(
    rules: readonly KeybindingRule[],
    readonly os: OperatingSystem
  ) {
    for (const rule of rules) {
      const key = keyForPlatform(rule, os)
      const list = this.byCommand.get(rule.command) ?? []
      list.push(KeySequence.parse(key))
      this.byCommand.set(rule.command, list)
    }
  }

  /** The binding shown in menus: the first rule for the command. */
  primaryFor(command: CommandId): KeySequence | undefined {
    return this.byCommand.get(command)?.[0]
  }

  allFor(command: CommandId): readonly KeySequence[] {
    return this.byCommand.get(command) ?? []
  }
}
