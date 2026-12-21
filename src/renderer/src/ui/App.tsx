import { useWorkbench } from '../app/WorkbenchContext'
import { useStore } from '../base/Store'
import { EditorHost } from './components/EditorHost'
import { NoticeView } from './components/NoticeView'
import { ShortcutSheetView } from './components/ShortcutSheetView'
import { StatusBar } from './components/StatusBar'
import { TitleBar } from './components/TitleBar'
import { useWindowFocused } from './hooks/useWindowFocused'

export function App(): React.JSX.Element {
  const workbench = useWorkbench()
  const { statusBarVisible } = useStore(workbench.layout)
  const { open: commandBarOpen } = useStore(workbench.commandBar)
  const windowFocused = useWindowFocused()
  const statusBarShown = statusBarVisible || commandBarOpen

  return (
    <div
      className="workbench"
      data-os={workbench.os}
      data-window-focused={windowFocused}
      data-status-bar={statusBarShown}
    >
      <TitleBar />
      <EditorHost />
      {/* The command bar lives in the status bar, so it appears even when hidden. */}
      {statusBarShown && <StatusBar />}
      <ShortcutSheetView />
      <NoticeView />
    </div>
  )
}
