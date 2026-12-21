import { startCompletion, type Completion, type CompletionSource } from '@codemirror/autocomplete'
import { linter, type Diagnostic } from '@codemirror/lint'
import { EditorSelection, EditorState, type Extension } from '@codemirror/state'
import { hoverTooltip, type EditorView, type Tooltip } from '@codemirror/view'
import { describeType, type SettingInfo } from '@shared/settings/settingInfo'
import {
  checkSettingsText,
  settingsCompletion,
  settingsHover,
  type SettingsCompletionOption
} from '@shared/settings/settingsDocument'

const LINT_DELAY_MS = 300

/**
 * The user's settings.json files in the editor: completion of setting names (with
 * their default) and values, a hover with a setting's description, and problems
 * underlined (syntax errors, unknown settings, invalid values). For settings files
 * only (EditorLanguage); completion itself is turned on in baseExtensions.
 */
export function settingsAssist(): Extension {
  return [
    EditorState.languageData.of(() => [{ autocomplete: complete }]),
    linter((view) => diagnostics(view), { delay: LINT_DELAY_MS }),
    hoverTooltip((view, pos) => hover(view, pos))
  ]
}

const complete: CompletionSource = (context) => {
  const result = settingsCompletion(context.state.doc.toString(), context.pos)
  if (!result || result.options.length === 0) return null
  // Typing a key opens the list; after a colon, only Ctrl+Space or a letter does.
  if (!context.explicit && result.from === context.pos && result.to === context.pos) return null
  return {
    from: result.from,
    to: result.to,
    options: result.options.map(completion),
    filter: true
  }
}

function completion(option: SettingsCompletionOption): Completion {
  return {
    label: option.label,
    displayLabel: option.kind === 'key' ? option.info.key : undefined,
    detail: option.kind === 'key' ? JSON.stringify(option.info.defaultValue) : undefined,
    info: option.kind === 'key' ? () => infoDom(option.info) : undefined,
    type: option.kind === 'key' ? 'property' : 'constant',
    apply: (view, _completion, from, to) => {
      const [start, end] = option.select
      view.dispatch({
        changes: { from, to, insert: option.insert },
        selection: EditorSelection.range(from + start, from + end),
        userEvent: 'input.complete'
      })
      // A new setting with a few possible values: offer them at once.
      const kind = option.info.type.kind
      if (option.kind === 'key' && start !== end && (kind === 'enum' || kind === 'boolean')) {
        startCompletion(view)
      }
    }
  }
}

function diagnostics(view: EditorView): Diagnostic[] {
  return checkSettingsText(view.state.doc.toString()).map((problem) => ({
    ...problem,
    source: 'settings'
  }))
}

function hover(view: EditorView, pos: number): Tooltip | null {
  const found = settingsHover(view.state.doc.toString(), pos)
  if (!found) return null
  return {
    pos: found.from,
    end: found.to,
    above: true,
    create: () => ({ dom: infoDom(found.info) })
  }
}

/** The setting's name, description, accepted values and default. */
function infoDom(info: SettingInfo): HTMLElement {
  const root = element('div', 'cm-setting-hover')
  root.appendChild(element('div', 'cm-setting-hover__title', info.key))
  if (info.description) {
    root.appendChild(element('div', 'cm-setting-hover__text', info.description))
  }
  const facts = root.appendChild(element('div', 'cm-setting-hover__detail'))
  facts.textContent = `${describeType(info.type)}. Default: ${JSON.stringify(info.defaultValue)}`
  return root
}

function element(tag: string, className: string, text?: string): HTMLElement {
  const node = document.createElement(tag)
  node.className = className
  if (text !== undefined) node.textContent = text
  return node
}
