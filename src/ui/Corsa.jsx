import { useState } from 'react'
import { ChevronDown, ChevronUp, Square } from 'lucide-react'
import { corsaValida } from '../../supabase/functions/scene/corsa.js'
import { ewelink } from '../lib/server.js'

const PASSI = [['chiusa', 'Chiusa', 'tutta chiusa, come la vuoi'], ['meta', 'Metà', 'a metà'], ['aperta', 'Aperta', 'tutta aperta, come la vuoi']]

// Tre passi: si porta la tapparella nel punto voluto e si salva. I comandi qui vanno al modulo senza conversioni.
export default function Corsa({ x, regola, fine }) {
  const [punti, setPunti] = useState({})
  const [passo, setPasso] = useState(0)
  const [attesa, setAttesa] = useState(false)
  const [errore, setErrore] = useState('')
  const [chiave, nome, dove] = PASSI[passo]
  const { id, canale } = x.ewelink
  const manda = (pos) => { setErrore(''); ewelink({ azione: 'comando', id, canale, pos }).catch((e) => setErrore(e.message)) }

  const salva = async () => {
    setAttesa(true); setErrore('')
    try {
      // prima si ferma, poi si chiede al modulo dov'e' arrivata
      await ewelink({ azione: 'comando', id, canale, pos: 'ferma' })
      await new Promise((r) => setTimeout(r, 2500))
      const { dispositivi } = await ewelink({ azione: 'dispositivi' })
      const v = dispositivi.find((d) => d.id === id)?.canali.find((k) => k.canale === canale)?.pos
      if (v === undefined) throw new Error('Il modulo non risponde. Riprova.')
      const nuovi = { ...punti, [chiave]: v }
      if (passo < 2) { setPunti(nuovi); setPasso(passo + 1) }
      else if (corsaValida(nuovi)) { regola(x.id, nuovi, v); fine() }
      else { setPunti({}); setPasso(0); setErrore('Le tre posizioni risultano uguali o in disordine. Se si ripete, fai prima la calibrazione della corsa in eWeLink.') }
    } catch (e) { setErrore(e.message) }
    setAttesa(false)
  }

  return (
    <div className="pila">
      <p className="vuoto centro">Passo {passo + 1} di 3. Porta la tapparella {dove}, poi salva.</p>
      <div className="piumeno">
        <button className="tondo" aria-label="Su" onClick={() => manda(100)}><ChevronUp className="ico" aria-hidden /></button>
        <button className="tondo" aria-label="Ferma" onClick={() => manda('ferma')}><Square className="ico" aria-hidden /></button>
        <button className="tondo" aria-label="Giù" onClick={() => manda(0)}><ChevronDown className="ico" aria-hidden /></button>
      </div>
      <button className="btn pieno" disabled={attesa} onClick={salva}>{attesa ? 'Salvo…' : `Salva come ${nome}`}</button>
      <button className="btn" disabled={attesa} onClick={fine}>Annulla</button>
      {x.corsa && <button className="btn rosso" disabled={attesa} onClick={() => { regola(x.id, null); fine() }}>Togli la regolazione</button>}
      <p className="errore" role="alert">{errore}</p>
    </div>
  )
}
