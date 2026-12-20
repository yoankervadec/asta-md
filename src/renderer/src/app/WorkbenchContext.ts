import { createContext, useContext } from 'react'
import type { Workbench } from './Workbench'

export const WorkbenchContext = createContext<Workbench | null>(null)

export function useWorkbench(): Workbench {
  const workbench = useContext(WorkbenchContext)
  if (!workbench) throw new Error('useWorkbench() used outside <WorkbenchContext.Provider>')
  return workbench
}
