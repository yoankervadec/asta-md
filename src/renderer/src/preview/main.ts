import '../styles/workbench.css'
import '../styles/syntax-tokens.css'
import '../styles/math.css'
import '../styles/preview.css'

import type { PreviewBridge } from '@shared/ipc/bridge'
import { PreviewPage } from './PreviewPage'

// The preload is generic and exposes the same object to every page; this page
// speaks the preview's contract.
const bridge = window.asta as unknown as PreviewBridge

void PreviewPage.create(bridge, document.getElementById('root')!)
