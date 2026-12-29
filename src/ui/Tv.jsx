import { useEffect, useState } from 'react'
import { tv } from '../lib/server.js'
import { Fuori } from './Dispositivo.jsx'

// La TV racconta se è accesa e cosa sta mostrando. I tasti non li accetta da un programma
// installato su di lei (provato), quindi per comandarla si apre SmartThings.
export default function Tv({ x }) {
  const [s, setS] = useState(null)
  const [errore, setErrore] = useState('')

  useEffect(() => {
    let vivo = true
    const leggi = async () => {
      try { const r = await tv({ azione: 'leggi' }); if (vivo) { setS(r); setErrore('') } }
      catch (e) { if (vivo) setErrore(e.message) }
    }
    leggi()
    const t = setInterval(() => { if (!document.hidden) leggi() }, 5000)
    return () => { vivo = false; clearInterval(t) }
  }, [])

  const stato = !s ? 'Leggo la TV…' : s.inLinea && s.accesa ? ['Accesa', s.app].filter(Boolean).join(' · ') : 'Spenta o non collegata'

  return (
    <div className="pila">
      <p className="vuoto centro" aria-live="polite">{errore || stato}</p>
      <Fuori x={x} className="btn pieno">Comanda con {x.app}</Fuori>
    </div>
  )
}
