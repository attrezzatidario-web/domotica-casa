import { useEffect, useState } from 'react'
import { alexa } from '../lib/server.js'
import Annuncio from './Annuncio.jsx'

const FRASI = ['Alexa, chiedi a casa nostra di accendere la lampada 1', 'Alexa, chiedi a casa nostra di spegnere tutte le luci', 'Alexa, chiedi a casa nostra cosa fa la lavatrice', 'Alexa, chiedi a casa nostra di mettere la TV a 20', 'Alexa, chiedi a casa nostra di inserire l’allarme']
const quando = (t) => {
  const d = new Date(t), ora = d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })
  return d.toDateString() === new Date().toDateString() ? ora : `${d.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })}, ${ora}`
}

// Cosa si puo' dire e cosa ha capito: e i messaggi da far dire in casa.
export default function Alexa() {
  const [lista, setLista] = useState(null)
  const [errore, setErrore] = useState('')
  const [tutte, setTutte] = useState(false)
  useEffect(() => {
    let vivo = true
    const leggi = () => !document.hidden && alexa({ azione: 'richieste' }).then((r) => { if (vivo) { setLista(r.richieste); setErrore('') } }, (e) => vivo && setErrore(e.message))
    leggi()
    const t = setInterval(leggi, 8000)
    return () => { vivo = false; clearInterval(t) }
  }, [])
  return (
    <div className="pila">
      <Annuncio />
      <div className="sez"><h2>Cosa puoi dirle</h2></div>
      <p className="vuoto">Di’ «Alexa, apri casa nostra» e poi parla normalmente, oppure tutto insieme:</p>
      <ul className="frasi">{FRASI.map((f) => <li key={f}>{f}</li>)}</ul>
      <div className="sez"><h2>Ultime richieste</h2></div>
      {errore && <p className="errore" role="alert">{errore}</p>}
      {!lista && !errore && <p className="vuoto">Leggo…</p>}
      {lista?.length === 0 && <p className="vuoto">Nessuna richiesta ancora.</p>}
      {lista?.length > 0 && <div className="dialogo">{lista.slice(0, tutte ? 20 : 5).map((r) => (
        <div key={r.t}><small>{quando(r.t)}</small><p className="chiesto">{r.domanda}</p><p className="detto">{r.risposta}</p></div>
      ))}</div>}
      {lista?.length > 5 && !tutte && <button className="btn" onClick={() => setTutte(true)}>Mostra tutte</button>}
      <p className="vuoto centro">Per l’allarme, a voce si può solo inserire.</p>
    </div>
  )
}
