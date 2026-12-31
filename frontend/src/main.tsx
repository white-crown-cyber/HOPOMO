import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './app/App'
import './styles/noto-emoji.css';
import './styles/global.css'
import { startAppShell } from './shared/services/push'
import { startErrorReports } from './shared/services/errorReports'

startErrorReports()
startAppShell()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>,
)
