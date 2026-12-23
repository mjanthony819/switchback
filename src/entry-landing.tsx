import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './components/arc/foundation.css'
import './index.css'
import Landing from './pages/Landing'

document.documentElement.setAttribute('data-theme', 'light')
document.documentElement.setAttribute('data-accent', 'green')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Landing />
  </StrictMode>,
)
