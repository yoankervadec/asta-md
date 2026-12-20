import { useWorkbench } from '../../app/WorkbenchContext'
import { useStore } from '../../base/Store'

/** The current notice, if any (Notice.ts). A click dismisses it. */
export function NoticeView(): React.JSX.Element | null {
  const { notice } = useWorkbench()
  const { message, id } = useStore(notice)
  if (message === null) return null
  return (
    <div
      key={id}
      className="notice"
      role="status"
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => notice.hide()}
    >
      {message}
    </div>
  )
}
