import type { ComponentCall } from './ComponentCall'
import { ComponentDefinition, type ComponentSource } from './ComponentDefinition'
import type { ComponentProblem } from './ComponentProblem'

/**
 * The components a document can use: the global ones, with its environment's
 * layered on top (an environment component replaces a global one of the same name).
 */
export class ComponentSet {
  static readonly empty = new ComponentSet([])

  private readonly byName: ReadonlyMap<string, ComponentDefinition>

  constructor(definitions: Iterable<ComponentDefinition>) {
    this.byName = new Map([...definitions].map((d) => [d.name, d]))
  }

  /** Parses component files. Their problems are reported where they are read (main). */
  static fromSources(sources: readonly ComponentSource[]): ComponentSet {
    return new ComponentSet(
      sources.map((s) => ComponentDefinition.parse(s.name, s.language, s.text).definition)
    )
  }

  /** `global`, then `environment` on top. */
  static layered(global: ComponentSet, environment: ComponentSet): ComponentSet {
    return new ComponentSet([...global.all(), ...environment.all()])
  }

  get(name: string): ComponentDefinition | undefined {
    return this.byName.get(name)
  }

  /** Sorted by name. */
  all(): ComponentDefinition[] {
    return [...this.byName.values()].sort((a, b) => a.name.localeCompare(b.name))
  }

  /**
   * What is wrong with one call (not inside its children): unknown component,
   * missing required parameter, unknown or repeated attribute. An unknown
   * component is only a warning: `List<String>` in prose is not a mistake.
   */
  check(call: ComponentCall): ComponentProblem[] {
    const definition = this.get(call.name)
    if (!definition) {
      return [
        {
          message: `Unknown component <${call.name}>.`,
          severity: 'warning',
          from: call.nameFrom,
          to: call.nameTo,
          component: call.name,
          code: 'unknownComponent'
        }
      ]
    }
    const problems: ComponentProblem[] = []
    const seen = new Set<string>()
    for (const attribute of call.attributes) {
      if (seen.has(attribute.name)) {
        problems.push(warning(`"${attribute.name}" is given twice; the last one wins.`, attribute))
      } else if (!definition.params.has(attribute.name)) {
        problems.push(warning(`<${call.name}> has no parameter "${attribute.name}".`, attribute))
      }
      seen.add(attribute.name)
    }
    for (const param of definition.params.values()) {
      if (param.required && !seen.has(param.name)) {
        problems.push(error(`<${call.name}> needs "${param.name}".`, call.nameFrom, call.nameTo))
      }
    }
    return problems
  }
}

/** Component files as a document sees them: `environment` replaces `global` by name. Sorted. */
export function layerComponentSources(
  global: readonly ComponentSource[],
  environment: readonly ComponentSource[]
): ComponentSource[] {
  const byName = new Map(global.map((s) => [s.name, s]))
  for (const source of environment) byName.set(source.name, source)
  return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name))
}

function error(message: string, from: number, to: number): ComponentProblem {
  return { message, severity: 'error', from, to }
}

function warning(message: string, range: { from: number; to: number }): ComponentProblem {
  return { message, severity: 'warning', from: range.from, to: range.to }
}
