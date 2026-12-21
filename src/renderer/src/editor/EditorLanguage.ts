import { css } from '@codemirror/lang-css'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { StreamLanguage, type StreamParser } from '@codemirror/language'
import { languages } from '@codemirror/language-data'
import { json } from '@codemirror/legacy-modes/mode/javascript'
import { Compartment, type Extension } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { languageForPath, type LanguageId } from '@shared/languages/documentLanguage'
import { Store } from '../base/Store'
import type { EditorController } from './EditorController'
import { frontMatterSyntax } from './frontMatter'

export interface EditorLanguageState {
  readonly id: LanguageId
  /** One of the user's settings files (settings.json): JSON with completion and checks. */
  readonly settingsFile: boolean
}

export interface LanguageExtensions {
  /** For Markdown documents only (component completion and checks). */
  readonly markdown: Extension
  /** For settings files only (completion, hovers and checks of settings). */
  readonly settings: Extension
  /** Whether a path is one of the user's settings files. */
  readonly isSettingsFile: (filePath: string | null) => boolean
}

/**
 * The document's language, from its file name: Markdown, or JSON and CSS for the
 * user's settings and stylesheets. It decides the syntax (highlighting, folding,
 * comment toggling) and what only makes sense in prose: spell checking and the
 * Markdown-only extensions it is given (components). It lives in a Compartment,
 * so a Save As under another extension switches language in place.
 *
 * Other Markdown-only features ask `id` (the `editorLangId` context key).
 */
export class EditorLanguage extends Store<EditorLanguageState> {
  private readonly compartment = new Compartment()
  private editor: EditorController | undefined

  constructor(
    filePath: string | null,
    private readonly extensions: LanguageExtensions
  ) {
    super({
      id: languageForPath(filePath),
      settingsFile: extensions.isSettingsFile(filePath)
    })
  }

  get id(): LanguageId {
    return this.current.id
  }

  get isMarkdown(): boolean {
    return this.current.id === 'markdown'
  }

  /** The initial extension, to pass to the EditorController. */
  extension(): Extension {
    return this.compartment.of(this.languageExtension())
  }

  attach(editor: EditorController): void {
    this.editor = editor
  }

  /** The document now has this path (saved under another name, or replaced). */
  setPath(filePath: string | null): void {
    const id = languageForPath(filePath)
    const settingsFile = this.extensions.isSettingsFile(filePath)
    if (id === this.current.id && settingsFile === this.current.settingsFile) return
    this.update({ id, settingsFile })
    this.refresh()
  }

  /**
   * Another document is in the editor, in a fresh state whose compartment holds
   * the language it was created with: apply this document's language.
   */
  reset(filePath: string | null): void {
    this.update({
      id: languageForPath(filePath),
      settingsFile: this.extensions.isSettingsFile(filePath)
    })
    this.refresh()
  }

  private refresh(): void {
    this.editor?.reconfigure([this.compartment.reconfigure(this.languageExtension())])
  }

  private languageExtension(): Extension {
    switch (this.current.id) {
      case 'markdown':
        return [
          // GitHub-flavoured Markdown (tables, task lists, strikethrough), with raw
          // HTML highlighted and fenced code highlighted in its own language (each
          // language is loaded the first time it appears). Also gives list
          // continuation on Enter and "paste a URL over a selection = link".
          // The front matter at the top is read as YAML (frontMatter.ts).
          markdown({
            base: markdownLanguage,
            codeLanguages: languages,
            extensions: frontMatterSyntax
          }),
          this.extensions.markdown,
          // Native spelling (macOS system checker; Windows spellchecker elsewhere).
          EditorView.contentAttributes.of({ spellcheck: 'true', autocorrect: 'off' })
        ]
      case 'json':
        return [
          JSON_WITH_COMMENTS,
          NO_SPELLING,
          this.current.settingsFile ? this.extensions.settings : []
        ]
      case 'css':
        return [css(), NO_SPELLING]
    }
  }
}

/** Code is not prose: no spelling underlines. */
const NO_SPELLING = EditorView.contentAttributes.of({ spellcheck: 'false', autocorrect: 'off' })

/**
 * JSON that accepts comments, as settings.json and .asta.json do. The JSON
 * parser (@lezer/json) marks comments as errors, so this uses the classic JSON
 * mode, which reads them. Object keys are styled as properties only, not as
 * strings too.
 */
const JSON_WITH_COMMENTS = StreamLanguage.define<unknown>({
  ...(json as StreamParser<unknown>),
  name: 'json',
  token(stream, state) {
    const style = json.token(stream, state as never)
    return style === 'string property' ? 'property' : style
  },
  languageData: {
    commentTokens: { line: '//', block: { open: '/*', close: '*/' } },
    closeBrackets: { brackets: ['[', '{', '"'] }
  }
})
