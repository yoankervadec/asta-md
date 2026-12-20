import { Commands } from '@shared/commands/commands'
import { useWorkbench } from '../../app/WorkbenchContext'
import { useStore } from '../../base/Store'
import { PinButton } from './PinButton'

/**
 * Replaces the native title bar: draggable, shows the document name (with a dot
 * while there are unsaved changes), and holds the always-on-top button. Its
 * bottom edge only shows once text has scrolled underneath it.
 */
export function TitleBar(): React.JSX.Element {
  const workbench = useWorkbench()
  const { displayName, filePath, dirty } = useStore(workbench.document)
  const { alwaysOnTop } = useStore(workbench.window)
  const { scrolledFromTop } = useStore(workbench.editorStatus)
  const pinShortcut = workbench.keybindingResolver
    .primaryFor(Commands.toggleAlwaysOnTop.id)
    ?.toLabel(workbench.os)

  return (
    <header className="title-bar" data-edge={scrolledFromTop}>
      <div className="title-bar__title" title={filePath ?? undefined}>
        {dirty && <span className="title-bar__edited" aria-label="Edited" />}
        {displayName}
      </div>
      <div className="title-bar__actions">
        <PinButton
          pinned={alwaysOnTop}
          shortcut={pinShortcut}
          onToggle={() => void workbench.commands.execute(Commands.toggleAlwaysOnTop.id)}
        />
      </div>
    </header>
  )
}
