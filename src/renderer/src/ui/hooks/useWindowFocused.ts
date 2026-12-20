import { useSyncExternalStore } from 'react'

function subscribe(listener: () => void): () => void {
  window.addEventListener('focus', listener)
  window.addEventListener('blur', listener)
  return () => {
    window.removeEventListener('focus', listener)
    window.removeEventListener('blur', listener)
  }
}

/** Whether this window is the one receiving keys (macOS dims inactive windows). */
export function useWindowFocused(): boolean {
  return useSyncExternalStore(subscribe, () => document.hasFocus())
}
