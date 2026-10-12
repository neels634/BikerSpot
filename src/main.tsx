import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import './index.css'
import { setupNative } from './native'
import { initAuth } from './backend/auth'
import { initRidesSync } from './rides/sync'
import { startNotifications } from './notifications/store'

setupNative()
initAuth()
initRidesSync()
startNotifications()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
)
