import { useWorkbench } from '../app/WorkbenchContext'
import { EditorHost } from './components/EditorHost'
import { TitleBar } from './components/TitleBar'

export function App(): React.JSX.Element {
  const { os } = useWorkbench()
  return (
    <div className="workbench" data-os={os}>
      <TitleBar />
      <EditorHost />
    </div>
  )
}
