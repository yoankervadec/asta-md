import type { Extension, Text } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import type { AstaBridge } from '@shared/ipc/bridge'
import type { EditorController } from './EditorController'

/**
 * Images pasted or dropped into a Markdown document: main saves each one in
 * the document's image folder (markdown.images.folder, "assets" next to the
 * document), and the editor gets a link to it, `![name](assets/name.png)`, in
 * place of the selection (paste), or as a paragraph of their own where they
 * were dropped. Other files and text are left to the editor.
 */
export class ImagePaster {
  private editor: EditorController | undefined

  constructor(private readonly bridge: AstaBridge) {}

  attach(editor: EditorController): void {
    this.editor = editor
  }

  /** To pass to the EditorController, in Markdown documents only. */
  extension(): Extension {
    return EditorView.domEventHandlers({
      paste: (event) => {
        const images = imagesIn(event.clipboardData)
        if (images.length === 0) return false
        event.preventDefault()
        void this.insert(images, undefined)
        return true
      },
      drop: (event, view) => {
        const images = imagesIn(event.dataTransfer)
        if (images.length === 0) return false
        event.preventDefault()
        const pos = view.posAtCoords({ x: event.clientX, y: event.clientY })
        void this.insert(images, pos ?? undefined)
        return true
      }
    })
  }

  /** Saves the images, then links them at `pos`, or in place of the selection. */
  private async insert(images: readonly File[], pos: number | undefined): Promise<void> {
    const links: string[] = []
    for (const image of images) {
      const data = new Uint8Array(await image.arrayBuffer())
      const path = await this.bridge.invoke('image:save', {
        name: image.name,
        type: image.type,
        data
      })
      if (!path) return
      links.push(`![${altText(image.name)}](${path})`)
    }
    const editor = this.editor
    if (!editor) return
    let text = links.join('\n')
    // The document may have changed while saving: stay inside it.
    const at = pos === undefined ? undefined : Math.min(pos, editor.document.length)
    const { from, to } = at === undefined ? editor.state.selection.main : { from: at, to: at }
    if (at !== undefined) text = asParagraph(editor.document, at, text)
    editor.apply({
      changes: { from, to, insert: text },
      selection: { anchor: from + text.length },
      userEvent: pos === undefined ? 'input.paste' : 'input.drop',
      scrollIntoView: true
    })
    editor.focus()
  }
}

function imagesIn(data: DataTransfer | null): File[] {
  return [...(data?.files ?? [])].filter((file) => file.type.startsWith('image/'))
}

/** The file name without its extension; nothing for a screenshot's "image.png". */
function altText(name: string): string {
  const stem = name.replace(/\.[^.]+$/, '')
  return stem === 'image' ? '' : stem.replace(/[[\]\\]/g, '')
}

/**
 * `text`, to insert at `pos`, with the line breaks that make it a paragraph of
 * its own: a blank line between it and any text before or after it.
 */
export function asParagraph(doc: Text, pos: number, text: string): string {
  const line = doc.lineAt(pos)
  const blank = (number: number): boolean =>
    number < 1 || number > doc.lines || doc.line(number).text.trim() === ''
  let before = ''
  if (doc.sliceString(line.from, pos).trim() !== '') before = '\n\n'
  else if (!blank(line.number - 1)) before = '\n'
  let after = ''
  if (doc.sliceString(pos, line.to).trim() !== '') after = '\n\n'
  else if (!blank(line.number + 1)) after = '\n'
  return before + text + after
}
