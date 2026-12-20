import type { Completion, CompletionResult, CompletionSource } from '@codemirror/autocomplete'
import { syntaxTree } from '@codemirror/language'
import { forceLinting, linter, type Diagnostic } from '@codemirror/lint'
import { EditorSelection, EditorState, type Extension } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'
import type { SyntaxNode } from '@lezer/common'
import { ComponentCallParser } from '@shared/components/ComponentCallParser'
import type { ComponentDefinition, ComponentParam } from '@shared/components/ComponentDefinition'
import {
  callAt,
  checkDocument,
  completionContextAt,
  scanDocument
} from '@shared/components/ComponentDocument'
import type { ComponentSet } from '@shared/components/ComponentSet'
import type { ComponentStore } from '../components/ComponentStore'
import type { EditorController } from './EditorController'

/** Nodes where a tag is just text, as in ComponentCallParser. */
const VERBATIM_NODES = new Set([
  'FencedCode',
  'CodeBlock',
  'InlineCode',
  'CommentBlock',
  'Comment',
  'FrontMatter'
])
/** How far back completion looks for the start of a tag. */
const LOOK_BEHIND = 2000
const LINT_DELAY_MS = 500

/**
 * Components in the editor:
 * - completion of component names after `<`, and of parameters inside a tag;
 * - diagnostics: unknown components (a warning), missing or unknown parameters,
 *   unclosed tags;
 * - which component the cursor is on, for "Go to Component".
 * Everything follows the document's ComponentSet, which changes with its
 * environment and whenever a component file is saved.
 */
export class ComponentAssist {
  private readonly parser = new ComponentCallParser()
  private editor: EditorController | undefined

  constructor(private readonly store: ComponentStore) {
    store.subscribe(() => this.editor?.run((view) => (forceLinting(view), true)))
  }

  private get components(): ComponentSet {
    return this.store.current.components
  }

  /** Pass to the EditorController. Completion itself is turned on in baseExtensions. */
  extension(): Extension {
    return [
      EditorState.languageData.of(() => [{ autocomplete: this.complete }]),
      linter((view) => this.diagnostics(view), { delay: LINT_DELAY_MS })
    ]
  }

  attach(editor: EditorController): void {
    this.editor = editor
  }

  /** The name of the component whose opening tag holds the cursor. */
  componentAtCursor(): string | undefined {
    if (!this.editor) return undefined
    const state = this.editor.state
    const { calls } = scanDocument(state.doc.toString(), this.parser)
    return callAt(calls, state.selection.main.head)?.name
  }

  private diagnostics(view: EditorView): Diagnostic[] {
    return checkDocument(view.state.doc.toString(), this.components, this.parser).map((p) => ({
      from: p.from,
      to: p.to,
      severity: p.severity,
      message: p.message,
      source: 'components'
    }))
  }

  private readonly complete: CompletionSource = (context) => {
    if (this.components.all().length === 0 || isVerbatim(context.state, context.pos)) return null
    const start = Math.max(0, context.pos - LOOK_BEHIND)
    const before = context.state.sliceDoc(start, context.pos)
    const where = completionContextAt(before, start)
    if (!where) return null

    if (where.kind === 'name') {
      // A lone "<" is too common to open a list on: wait for a capital, or Ctrl+Space.
      if (where.from === context.pos && !context.explicit) return null
      const after = context.state.sliceDoc(context.pos, context.state.doc.lineAt(context.pos).to)
      const complete = after.trim() === ''
      return result(
        where.from,
        this.components.all().map((d) => nameCompletion(d, complete)),
        /^[A-Za-z0-9_]*$/
      )
    }

    const definition = this.components.get(where.component)
    if (!definition) return null
    const options = [...definition.params.values()]
      .filter((p) => !where.given.includes(p.name))
      .map(paramCompletion)
    return result(where.from, options, /^[\w:.-]*$/)
  }
}

function result(from: number, options: Completion[], validFor: RegExp): CompletionResult | null {
  return options.length > 0 ? { from, options, validFor } : null
}

function isVerbatim(state: EditorState, position: number): boolean {
  for (
    let node: SyntaxNode | null = syntaxTree(state).resolveInner(position, -1);
    node;
    node = node.parent
  ) {
    if (VERBATIM_NODES.has(node.name)) return true
  }
  return false
}

/**
 * The name; at the end of a line, the whole tag: required parameters with the
 * cursor in the first one's quotes, and "/>". Mid-line, the name alone, so
 * renaming the component in a written tag leaves its attributes alone.
 */
function nameCompletion(definition: ComponentDefinition, complete: boolean): Completion {
  const required = [...definition.params.values()].filter((p) => p.required)
  return {
    label: definition.name,
    detail: definition.language === 'html' ? 'HTML' : 'Markdown',
    info: describe(definition),
    type: 'class',
    apply: (view, _completion, from, to) => {
      if (!complete) return insert(view, from, to, definition.name, definition.name.length)
      const attributes = required.map((p) => ` ${p.name}=""`).join('')
      const text = `${definition.name}${attributes} />`
      const cursor =
        required.length > 0 ? definition.name.length + required[0].name.length + 3 : text.length
      insert(view, from, to, text, cursor)
    }
  }
}

function paramCompletion(param: ComponentParam): Completion {
  return {
    label: param.name,
    detail: param.required
      ? 'required'
      : param.defaultValue
        ? `= ${param.defaultValue}`
        : undefined,
    info: param.description,
    type: 'property',
    boost: param.required ? 1 : 0,
    apply: (view, _completion, from, to) =>
      insert(view, from, to, `${param.name}=""`, param.name.length + 2)
  }
}

/** Replaces from..to with `text` and puts the cursor `cursor` characters into it. */
function insert(view: EditorView, from: number, to: number, text: string, cursor: number): void {
  view.dispatch({
    changes: { from, to, insert: text },
    selection: EditorSelection.cursor(from + cursor),
    userEvent: 'input.complete'
  })
}

function describe(definition: ComponentDefinition): string {
  const lines = definition.description ? [definition.description] : []
  for (const param of definition.params.values()) {
    const note = param.required
      ? ' (required)'
      : param.defaultValue
        ? ` = "${param.defaultValue}"`
        : ''
    lines.push(`${param.name}${note}${param.description ? `: ${param.description}` : ''}`)
  }
  return lines.join('\n')
}
