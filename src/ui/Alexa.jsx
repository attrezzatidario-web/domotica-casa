import { useEffect, useState } from 'react'
import { alexa } from '../lib/server.js'
import Annuncio from './Annuncio.jsx'
import Avvisi from './Avvisi.jsx'
import { Segmenti } from './Base.jsx'

const FRASI = ['Alexa, chiedi a casa nostra di accendere la lampada 1', 'Alexa, chiedi a casa nostra di spegnere tutte le luci', 'Alexa, chiedi a casa nostra cosa fa la lavatrice', 'Alexa, chiedi a casa nostra di mettere la TV a 20', 'Alexa, chiedi a casa nostra di inserire l’allarme']
const quando = (t) => {
  const d = new Date(t), ora = d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })
  return d.toDateString() === new Date().toDateString() ? ora : `${d.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })}, ${ora}`
}

// Finestra fissa con quattro pagine: si muove solo l'elenco dentro la pagina, mai la finestra.
export default function Alexa() {
  const [pagina, setPagina] = useState('parla')
  const [lista, setLista] = useState(null)
  const [errore, setErrore] = useState('')
  useEffect(() => {
    if (pagina !== 'richieste') return
    let vivo = true
    const leggi = () => !document.hidden && alexa({ azione: 'richieste' }).then((r) => { if (vivo) { setLista(r.richieste); setErrore('') } }, (e) => vivo && setErrore(e.message))
    leggi()
    const t = setInterval(leggi, 8000)
    return () => { vivo = false; clearInterval(t) }
  }, [pagina])
  return (
    <div className="alexa">
      <Segmenti etichetta="Pagina" voci={[['parla', 'Parla'], ['avvisi', 'Avvisi'], ['frasi', 'Frasi'], ['richieste', 'Richieste']]} scelta={pagina} cambia={setPagina} />
      <div className="alexa-pagina" hidden={pagina !== 'parla'}><Annuncio /></div>
      {pagina === 'avvisi' && <Avvisi />}
      {pagina === 'frasi' && <div className="alexa-pagina scorre">
        <p className="vuoto">Di’ «Alexa, apri casa nostra» e poi parla normalmente, oppure tutto insieme:</p>
        <ul className="frasi">{FRASI.map((f) => <li key={f}>{f}</li>)}</ul>
        <p className="vuoto">Per l’allarme, a voce si può solo inserire.</p>
      </div>}
      {pagina === 'richieste' && <div className="alexa-pagina scorre">
        {errore && <p className="errore" role="alert">{errore}</p>}
        {!lista && !errore && <p className="vuoto centro">Leggo…</p>}
        {lista?.length === 0 && <p className="vuoto centro">Nessuna richiesta ancora.</p>}
        {lista?.length > 0 && <div className="dialogo">{lista.map((r) => (
          <div key={r.t}><small>{quando(r.t)}</small><p className="chiesto">{r.domanda}</p><p className="detto">{r.risposta}</p></div>
        ))}</div>}
      </div>}
    </div>
  )
}
