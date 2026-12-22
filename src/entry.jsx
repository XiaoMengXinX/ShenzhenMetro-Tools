import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './main.jsx'
import { registerServiceWorker } from './pwa.js'

createRoot(document.getElementById('root')).render(<App />)
registerServiceWorker()
