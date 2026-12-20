import type { AstaBridge } from '@shared/ipc/bridge'

declare global {
  interface Window {
    asta: AstaBridge
  }
}
