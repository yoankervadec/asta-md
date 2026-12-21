import { useEffect, useMemo, useRef, useState } from 'react'
import { useWorkbench } from '../../app/WorkbenchContext'
import { useStore } from '../../base/Store'
import type { CommandBarItem } from '../../commandBar/CommandBar'

/** "File: Save" with the category faded and the matched characters marked. */
function Label({ item }: { readonly item: CommandBarItem }): React.JSX.Element {
  const matched = new Set(item.matches)
  const categoryEnd = item.prefixLength
  const parts: React.JSX.Element[] = []
  // Group consecutive characters with the same look, to keep the DOM small.
  let start = 0
  for (let i = 1; i <= item.label.length; i++) {
    const same =
      i < item.label.length &&
      matched.has(i) === matched.has(start) &&
      i < categoryEnd === start < categoryEnd
    if (same) continue
    const text = item.label.slice(start, i)
    const className = [
      start < categoryEnd ? 'command-bar__category' : '',
      matched.has(start) ? 'command-bar__match' : ''
    ]
      .filter(Boolean)
      .join(' ')
    parts.push(
      <span key={start} className={className || undefined}>
        {text}
      </span>
    )
    start = i
  }
  return <span className="command-bar__label">{parts}</span>
}

/** Starts afresh (empty query, first row) each time the bar opens. */
export function CommandBarView(): React.JSX.Element {
  const { session } = useStore(useWorkbench().commandBar)
  return <CommandBarSession key={session} session={session} />
}

/**
 * The command bar's input and results. Lives in the status bar (bottom left);
 * the list opens upward. Arrows (or Ctrl+N / Ctrl+P) move, Enter runs, Escape
 * or clicking elsewhere closes.
 */
function CommandBarSession({ session }: { readonly session: number }): React.JSX.Element {
  const { commandBar } = useWorkbench()
  const { placeholder } = useStore(commandBar)
  const [query, setQuery] = useState('')
  const items = useMemo(() => commandBar.search(query), [commandBar, query])
  const [index, setIndex] = useState(() =>
    Math.max(
      0,
      items.findIndex((item) => item.key === commandBar.initialKey)
    )
  )
  const list = useRef<HTMLUListElement>(null)

  const selected = Math.min(index, items.length - 1)

  useEffect(() => {
    list.current?.children[selected]?.scrollIntoView({ block: 'nearest' })
  }, [selected])

  const move = (delta: number): void => {
    if (items.length === 0) return
    setIndex((selected + delta + items.length) % items.length)
  }

  const onKeyDown = (event: React.KeyboardEvent): void => {
    const ctrlOnly = event.ctrlKey && !event.metaKey && !event.altKey
    if (event.key === 'ArrowDown' || (ctrlOnly && event.key === 'n')) move(1)
    else if (event.key === 'ArrowUp' || (ctrlOnly && event.key === 'p')) move(-1)
    else if (event.key === 'Enter' && items[selected]) void commandBar.accept(items[selected])
    else if (event.key === 'Escape') commandBar.hide(session)
    else return
    event.preventDefault()
  }

  return (
    <div className="command-bar">
      <ul className="command-bar__list" ref={list} role="listbox" id="command-bar-list">
        {items.length === 0 && <li className="command-bar__empty">No matches</li>}
        {items.map((item, i) => (
          <li
            key={item.key}
            id={`command-bar-item-${i}`}
            role="option"
            aria-selected={i === selected}
            className="command-bar__item"
            style={item.indent ? ({ '--indent': item.indent } as React.CSSProperties) : undefined}
            onMouseMove={() => i !== selected && setIndex(i)}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => void commandBar.accept(item)}
          >
            <Label item={item} />
            {item.hint && <span className="command-bar__hint">{item.hint}</span>}
          </li>
        ))}
      </ul>
      <span className="command-bar__prompt" aria-hidden="true">
        <svg viewBox="4 0 6 16" width="4.5" height="12">
          <path
            d="M5 4l4 4-4 4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      <input
        className="command-bar__input"
        autoFocus
        spellCheck={false}
        placeholder={placeholder}
        aria-label={placeholder}
        role="combobox"
        aria-expanded="true"
        aria-controls="command-bar-list"
        aria-activedescendant={items.length > 0 ? `command-bar-item-${selected}` : undefined}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value)
          setIndex(0)
        }}
        onKeyDown={onKeyDown}
        onBlur={() => commandBar.hide(session)}
      />
    </div>
  )
}
