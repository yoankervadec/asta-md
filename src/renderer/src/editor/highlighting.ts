import { syntaxHighlighting } from '@codemirror/language'
import type { Extension } from '@codemirror/state'
import { tokenClasses } from '@shared/syntax/tokenClasses'

/** The editor's syntax colours: the token classes of tokenClasses.ts. */
export function highlighting(): Extension {
  return syntaxHighlighting(tokenClasses)
}
