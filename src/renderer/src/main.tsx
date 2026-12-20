import './styles/workbench.css'
import './styles/syntax-tokens.css'
import './styles/editor-folding.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Workbench } from './app/Workbench'
import { WorkbenchContext } from './app/WorkbenchContext'
import { App } from './ui/App'

async function bootstrap(): Promise<void> {
  const workbench = await Workbench.create(window.asta)
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <WorkbenchContext.Provider value={workbench}>
        <App />
      </WorkbenchContext.Provider>
    </StrictMode>
  )
}

void bootstrap()
