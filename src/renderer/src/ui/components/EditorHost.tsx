import { useEffect, useRef } from 'react'
import { useWorkbench } from '../../app/WorkbenchContext'

/** The element CodeMirror lives in. All editor logic stays in EditorController. */
export function EditorHost(): React.JSX.Element {
  const { editor } = useWorkbench()
  const host = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!host.current) return
    editor.mount(host.current)
    editor.focus()
    return () => editor.unmount()
  }, [editor])

  return <main className="editor-host" ref={host} />
}
