interface PinButtonProps {
  readonly pinned: boolean
  readonly onToggle: () => void
}

/** Always-on-top toggle. Hidden until the title bar is hovered, unless pinned. */
export function PinButton({ pinned, onToggle }: PinButtonProps): React.JSX.Element {
  const label = pinned ? 'Stop keeping on top' : 'Keep on top'
  return (
    <button
      type="button"
      className="title-bar__button pin-button"
      aria-pressed={pinned}
      aria-label={label}
      title={label}
      onClick={onToggle}
    >
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
        <g
          transform="rotate(45 8 8)"
          fill={pinned ? 'currentColor' : 'none'}
          stroke="currentColor"
          strokeWidth="1.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="5.5" y="1.5" width="5" height="5.5" rx="1" />
          <path d="M4 7h8M8 7v7.5" />
        </g>
      </svg>
    </button>
  )
}
