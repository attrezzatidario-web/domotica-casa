import React from 'react'
import { createRoot } from 'react-dom/client'
import './casa.css'
import App from './App.jsx'
import { aggiornaDaSola } from './lib/aggiorna.js'

createRoot(document.getElementById('root')).render(<App />)
aggiornaDaSola()

// Su iPhone senza questo i tasti non rispondono alla pressione appena li tocchi.
document.addEventListener('touchstart', () => {}, { passive: true })
