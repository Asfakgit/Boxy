import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { initNativeShell, hideSplash } from './utils/nativeBridge'

initNativeShell()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Hide the native splash as soon as the first frame has been painted.
requestAnimationFrame(() => requestAnimationFrame(hideSplash))
