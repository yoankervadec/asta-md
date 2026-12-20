import { Commands } from '@shared/commands/commands'
import { useWorkbench } from '../../app/WorkbenchContext'
import { useStore } from '../../base/Store'
import { PinButton } from './PinButton'

/**
 * Replaces the native title bar: draggable, shows the document name the way
 * TextEdit does ("notes.md - Edited"), and holds the always-on-top button.
 */
export function TitleBar(): React.JSX.Element {
  const workbench = useWorkbench()
  const { displayName, dirty } = useStore(workbench.document)
  const { alwaysOnTop } = useStore(workbench.window)

  return (
    <header className="title-bar">
      <div className="title-bar__title">
        {displayName}
        {dirty && <span className="title-bar__edited"> — Edited</span>}
      </div>
      <div className="title-bar__actions">
        <PinButton
          pinned={alwaysOnTop}
          onToggle={() => void workbench.commands.execute(Commands.toggleAlwaysOnTop.id)}
        />
      </div>
    </header>
  )
}
