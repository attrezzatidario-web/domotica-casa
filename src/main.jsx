import React from 'react'
import { createRoot } from 'react-dom/client'
import './casa.css'
import App from './App.jsx'
import { aggiornaDaSola } from './lib/aggiorna.js'

createRoot(document.getElementById('root')).render(<App />)
aggiornaDaSola()
