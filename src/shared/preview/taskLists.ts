import type MarkdownIt from 'markdown-it'
import type { StateCore, Token } from 'markdown-it'
import { taskBoxState } from '../markdown/taskItem'

/** GitHub's class names, which user stylesheets written for GitHub expect. */
export const TASK_ITEM_CLASS = 'task-list-item'
export const TASK_CHECKBOX_CLASS = 'task-list-item-checkbox'
const TASK_LIST_CLASS = 'contains-task-list'

/**
 * Task lists in the preview: a list item starting with "[ ]" or "[x]" gets a
 * checkbox in place of the box, as on GitHub:
 *
 *   <ul class="contains-task-list">
 *     <li class="task-list-item"><input type="checkbox" class="task-list-item-checkbox" checked> done</li>
 *
 * The checkbox is left enabled: the preview page turns a click on it into an
 * edit of the text, and an export disables it.
 */
export function taskLists(markdownIt: InstanceType<typeof MarkdownIt>): void {
  markdownIt.core.ruler.after('inline', 'task_lists', (state: StateCore) => {
    const tokens = state.tokens
    for (let i = 2; i < tokens.length; i++) {
      if (tokens[i].type !== 'inline') continue
      if (tokens[i - 1].type !== 'paragraph_open' || tokens[i - 2].type !== 'list_item_open') {
        continue
      }
      if (makeTask(state, tokens[i])) markItem(tokens, i - 2)
    }
  })
}

/** Replaces the box at the start of an item's text with a checkbox; false if it has none. */
function makeTask(state: StateCore, inline: Token): boolean {
  const first = inline.children?.[0]
  if (!first || first.type !== 'text') return false
  const done = taskBoxState(first.content)
  if (done === undefined) return false
  first.content = first.content.slice(3)
  const checkbox = new state.Token('html_inline', '', 0)
  checkbox.content = `<input type="checkbox" class="${TASK_CHECKBOX_CLASS}"${done ? ' checked' : ''}>`
  inline.children!.unshift(checkbox)
  return true
}

/** Classes on the item and on its list (the nearest list opened before it, one level up). */
function markItem(tokens: Token[], itemIndex: number): void {
  const item = tokens[itemIndex]
  item.attrJoin('class', TASK_ITEM_CLASS)
  for (let i = itemIndex - 1; i >= 0; i--) {
    const token = tokens[i]
    const isList = token.type === 'bullet_list_open' || token.type === 'ordered_list_open'
    if (isList && token.level === item.level - 1) {
      if (!String(token.attrGet('class') ?? '').includes(TASK_LIST_CLASS)) {
        token.attrJoin('class', TASK_LIST_CLASS)
      }
      return
    }
  }
}
