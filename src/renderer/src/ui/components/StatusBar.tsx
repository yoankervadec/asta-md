import { Commands } from '@shared/commands/commands'
import type { EnvironmentInfo } from '@shared/ipc/contract'
import { useWorkbench } from '../../app/WorkbenchContext'
import { useStore } from '../../base/Store'
import { describeCount } from '../../editor/wordCount'
import { CommandBarView } from './CommandBarView'

function environmentTooltip({ name, source, exists }: EnvironmentInfo): string {
  if (!exists) return `No environment named "${name}" yet. Click to choose another.`
  const from = source === 'folder' ? 'folder default (.asta.json)' : 'set in the front matter'
  return `Environment "${name}", ${from}. Click to change.`
}

function plural(count: number, word: string): string {
  return `${count.toLocaleString()} ${word}${count === 1 ? '' : 's'}`
}

/**
 * The thin bar at the bottom of the window. In the left margin, the chevron that
 * opens the command bar. Then, in line with the text: the command bar while open,
 * or the pinned state and the section the cursor is in (a click opens Go to
 * Heading). In the middle, the document's environment. Right: cursor position,
 * selection and word count.
 */
export function StatusBar(): React.JSX.Element {
  const workbench = useWorkbench()
  const { open } = useStore(workbench.commandBar)
  const { alwaysOnTop } = useStore(workbench.window)
  const environment = useStore(workbench.environment)
  const status = useStore(workbench.editorStatus)
  const { trail } = useStore(workbench.sectionTrail)
  const shortcut = workbench.keybindingResolver
    .primaryFor(Commands.showCommands.id)
    ?.toLabel(workbench.os)

  return (
    <footer className="status-bar" data-command-bar={open}>
      <div className="status-bar__start">
        {open ? (
          <CommandBarView />
        ) : (
          <>
            <button
              type="button"
              className="status-bar__item status-bar__button status-bar__command"
              aria-label="Command bar"
              title={shortcut ? `Command bar (${shortcut})` : 'Command bar'}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => workbench.commandBar.showCommands()}
            >
              {/* Cropped to the stroke: no blank space before it in the corner. */}
              <svg viewBox="4 0 6 16" width="4.5" height="12" aria-hidden="true">
                <path
                  d="M5 4l4 4-4 4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            {alwaysOnTop && <span className="status-bar__item status-bar__accent">Pinned</span>}
            {trail.length > 0 && (
              <button
                type="button"
                className="status-bar__item status-bar__button status-bar__trail"
                title={`${trail.join(' \u203a ')}\nClick to go to a heading.`}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => void workbench.commands.execute(Commands.goToHeading.id)}
              >
                {/* Marks keep the text left to right in the right-to-left button (see CSS). */}
                {`\u200e${trail.join(' \u203a ')}\u200e`}
              </button>
            )}
          </>
        )}
      </div>

      {/* The environment, centred in the window, as the title is above. */}
      {!open && environment.name && (
        <div className="status-bar__center">
          <button
            type="button"
            className="status-bar__item status-bar__button status-bar__environment"
            data-missing={!environment.exists}
            title={environmentTooltip(environment)}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => void workbench.commands.execute(Commands.changeEnvironment.id)}
          >
            {environment.name}
          </button>
        </div>
      )}

      <div className="status-bar__end">
        {status.cursors > 1 && (
          <span className="status-bar__item">{plural(status.cursors, 'cursor')}</span>
        )}
        {status.selectedChars > 0 && (
          <span className="status-bar__item">{status.selectedChars.toLocaleString()} selected</span>
        )}
        <span className="status-bar__item">
          Ln {status.line}, Col {status.column}
        </span>
        <span className="status-bar__item" title={describeCount(status.selection ?? status)}>
          {status.selection
            ? `${status.selection.words.toLocaleString()} of ${plural(status.words, 'word')}`
            : plural(status.words, 'word')}
        </span>
      </div>
    </footer>
  )
}
