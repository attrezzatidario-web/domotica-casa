import { useEffect, useState } from 'react'
import { Clapperboard, Film, Music, PlaySquare, Tv as IconaTv } from 'lucide-react'
import { tv } from '../lib/server.js'
import { Fuori } from './Dispositivo.jsx'

// Nessun logo: solo un'icona generica per capire al volo il tipo di programma, a seconda del nome.
function iconaApp(nome = '') {
  const n = nome.toLowerCase()
  if (n.includes('youtube')) return PlaySquare
  if (n.includes('spotify') || n.includes('music')) return Music
  if (n.includes('netflix') || n.includes('prime') || n.includes('disney') || n.includes('video')) return Clapperboard
  return Film
}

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

  const accesa = s?.inLinea && s.accesa
  const Icona = accesa && s.app ? iconaApp(s.app) : IconaTv

  return (
    <div className="pila">
      {errore ? <p className="vuoto centro" aria-live="polite">{errore}</p> : !s ? (
        <p className="vuoto centro">Leggo la TV…</p>
      ) : (
        <div className="tv-stato" aria-live="polite">
          <span className={`tv-cerchio ${accesa ? 'su' : ''}`}><Icona className="ico" aria-hidden /></span>
          <p className="grande">{accesa ? 'Accesa' : 'Spenta o non collegata'}</p>
          {accesa && s.app && <p className="vuoto">{s.app}</p>}
        </div>
      )}
      <Fuori x={x} className="btn pieno">Comanda con {x.app}</Fuori>
    </div>
  )
}
