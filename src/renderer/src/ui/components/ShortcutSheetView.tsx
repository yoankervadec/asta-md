import { useMemo, useState } from 'react'
import { useWorkbench } from '../../app/WorkbenchContext'
import { useStore } from '../../base/Store'
import type { Shortcut } from '../../shortcuts/ShortcutCatalog'

/** A command's title, with the characters matched by the filter marked. */
function Title({ shortcut }: { readonly shortcut: Shortcut }): React.JSX.Element {
  if (shortcut.matches.length === 0) return <>{shortcut.title}</>
  const matched = new Set(shortcut.matches)
  return (
    <>
      {[...shortcut.title].map((char, i) =>
        matched.has(i) ? (
          <span key={i} className="shortcut-sheet__match">
            {char}
          </span>
        ) : (
          char
        )
      )}
    </>
  )
}

/** Starts afresh (empty filter) each time the sheet opens. */
export function ShortcutSheetView(): React.JSX.Element | null {
  const { open, session } = useStore(useWorkbench().shortcutSheet)
  return open ? <ShortcutSheetSession key={session} /> : null
}

/**
 * Every shortcut, by category, over the editor. Typing filters; Escape or a
 * click outside the panel closes it.
 */
function ShortcutSheetSession(): React.JSX.Element {
  const { shortcutSheet } = useWorkbench()
  const [query, setQuery] = useState('')
  const groups = useMemo(() => shortcutSheet.search(query), [shortcutSheet, query])

  return (
    <div className="shortcut-sheet" onMouseDown={() => shortcutSheet.hide()}>
      <div
        className="shortcut-sheet__panel"
        role="dialog"
        aria-label="Keyboard Shortcuts"
        // Clicks inside keep the filter focused and the sheet open.
        onMouseDown={(event) => {
          event.stopPropagation()
          if (!(event.target instanceof HTMLInputElement)) event.preventDefault()
        }}
      >
        <input
          className="shortcut-sheet__input"
          autoFocus
          spellCheck={false}
          placeholder="Filter keyboard shortcuts"
          aria-label="Filter keyboard shortcuts"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Escape') return
            event.preventDefault()
            shortcutSheet.hide()
          }}
          onBlur={() => shortcutSheet.hide()}
        />
        <div className="shortcut-sheet__groups">
          {groups.length === 0 && <p className="shortcut-sheet__empty">No matches</p>}
          {groups.map((group) => (
            <section key={group.category} className="shortcut-sheet__group">
              <h2 className="shortcut-sheet__category">{group.category}</h2>
              <dl>
                {group.shortcuts.map((shortcut) => (
                  <div key={shortcut.id} className="shortcut-sheet__row">
                    <dt>
                      <Title shortcut={shortcut} />
                    </dt>
                    <dd>
                      {shortcut.keys.map((key) => (
                        <kbd key={key}>{key}</kbd>
                      ))}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </div>
    </div>
  )
}
