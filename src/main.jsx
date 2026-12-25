import React from 'react'
import { createRoot } from 'react-dom/client'
import './kit/kit.css'
import './kit/kit.js'
import './casa.css'
import App from './App.jsx'
import { aggiornaDaSola } from './lib/aggiorna.js'

createRoot(document.getElementById('root')).render(<App />)
aggiornaDaSola()
