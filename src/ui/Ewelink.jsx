import { useState } from 'react'
import { ewelink } from '../lib/server.js'
import { Sez } from './Base.jsx'

// Collega l'account eWeLink e importa i Sonoff, un canale alla volta.
export default function Ewelink({ casa, aggiungi }) {
  const [trovati, setTrovati] = useState(null)
  const [errore, setErrore] = useState('')
  const [attesa, setAttesa] = useState('')
  const prova = (nome, fai) => async () => {
    setAttesa(nome); setErrore('')
    try { await fai() } catch (e) { setErrore(e.message) }
    setAttesa('')
  }
  const voci = trovati?.flatMap((d) => d.canali.map((k) => ({ ...k, id: d.id, online: d.online, nome: d.canali.length > 1 ? `${d.nome} ${k.canale + 1}` : d.nome })))
  const gia = (v) => casa.dispositivi.some((x) => x.ewelink?.id === v.id && x.ewelink.canale === v.canale)
  return (
    <Sez className="card">
      <div className="card-h"><h3>Sonoff</h3><span className="muted small">tramite eWeLink</span></div>
      <div className="dc-pulsanti">
        <button className="btn sm" disabled={!!attesa} onClick={prova('collega', async () => location.assign((await ewelink({ azione: 'collega' })).url))}>Collega account</button>
        <button className="btn sm" disabled={!!attesa} onClick={prova('cerca', async () => setTrovati((await ewelink({ azione: 'dispositivi' })).dispositivi))}>{attesa === 'cerca' ? 'Cerco…' : 'Cerca dispositivi'}</button>
      </div>
      <p className="dc-errore" role="alert">{errore}</p>
      {voci && (voci.length ? (
        <div className="dc-voci">
          {voci.map((v) => (
            <button key={v.id + v.canale} className="row" disabled={gia(v)} onClick={() => aggiungi({ nome: v.nome.slice(0, 30), tipo: 'luce', stanza: casa.stanze[0]?.id, app: 'eWeLink', pref: false, stato: { on: v.on }, ewelink: { id: v.id, canale: v.canale } })}>
              <i /><b>{v.nome}</b><span className={`chip ${v.online ? 'ok' : ''}`}>{gia(v) ? 'Aggiunto' : v.online ? 'Aggiungi' : 'Non in linea'}</span>
            </button>
          ))}
        </div>
      ) : <p className="dc-vuoto">Nessun interruttore Sonoff trovato in questo account.</p>)}
    </Sez>
  )
}
