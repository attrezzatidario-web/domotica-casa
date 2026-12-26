import { useState } from 'react'
import { accogli, postiLiberi } from '../lib/casa.js'
import { ewelink, hon, tuya } from '../lib/server.js'
import { Sez } from './Base.jsx'

const MARCHE = {
  tuya: { titolo: 'SmartLife', sotto: 'luci e prese', app: 'SmartLife', chiama: tuya },
  ewelink: { titolo: 'Sonoff', sotto: 'tramite eWeLink', app: 'eWeLink', chiama: ewelink, account: true },
  hon: { titolo: 'Condizionatore', sotto: 'tramite hOn', app: 'hOn', chiama: hon },
}

// Cerca i dispositivi veri di una marca e li aggiunge alla casa, un canale alla volta.
export default function Collega({ marca, casa, aggiungi }) {
  const { titolo, sotto, app, chiama, account } = MARCHE[marca]
  const [trovati, setTrovati] = useState(null)
  const [errore, setErrore] = useState('')
  const [attesa, setAttesa] = useState('')
  const prova = (nome, fai) => async () => {
    setAttesa(nome); setErrore('')
    try { await fai() } catch (e) { setErrore(e.message) }
    setAttesa('')
  }
  const voci = trovati?.flatMap((d) => d.canali.map((k, i) => ({ ...k, id: d.id, online: d.online, nome: d.canali.length > 1 ? `${d.nome} ${i + 1}` : d.nome })))
  const gia = (v) => casa.dispositivi.some((x) => x[marca]?.id === v.id && x[marca].canale === v.canale)
  // un condizionatore trovato prende il posto gia' pronto nel 3D
  const posto = (v) => { const [id, p] = Object.entries(casa.pianta?.punti ?? {}).find(([id, p]) => v.clima && p.clima && !casa.dispositivi.some((x) => x.punto === id)) ?? []; return id && { punto: id, stanza: p.stanza } }
  const scheda = (v) => {
    const base = { nome: v.nome.slice(0, 30), tipo: v.clima ? 'clima' : v.pos !== undefined ? 'tapparella' : v.aperto !== undefined ? 'sensore' : v.tipo ?? 'luce', stanza: casa.stanze[0]?.id, app, pref: false, stato: v.clima ? v.clima : v.pos !== undefined ? { pos: v.pos } : v.aperto !== undefined ? { aperto: v.online ? v.aperto : null } : { on: v.on, ...(v.lum ? { lum: v.lum } : marca === 'ewelink' && { lum: null }) }, [marca]: { id: v.id, canale: v.canale }, ...posto(v) }
    const luce = marca === 'tuya' && v.tipo === 'presa' && accogli(v.nome, casa)
    if (marca === 'ewelink') return { ...base, posti: postiLiberi(base, casa) }
    return luce ? { ...base, stato: { on: v.on, lum: null }, ...luce } : base
  }
  return (
    <Sez className="card">
      <div className="card-h"><h3>{titolo}</h3><span className="muted small">{sotto}</span></div>
      <div className="dc-pulsanti">
        {account && <button className="btn sm" disabled={!!attesa} onClick={prova('collega', async () => location.assign((await chiama({ azione: 'collega' })).url))}>Collega account</button>}
        <button className="btn sm" disabled={!!attesa} onClick={prova('cerca', async () => setTrovati((await chiama({ azione: 'dispositivi', cerca: true })).dispositivi))}>{attesa === 'cerca' ? 'Cerco…' : 'Cerca dispositivi'}</button>
      </div>
      <p className="dc-errore" role="alert">{errore}</p>
      {voci && (voci.length ? (
        <div className="dc-voci">
          {voci.map((v) => (
            <button key={v.id + v.canale} className="row" disabled={gia(v)} onClick={() => aggiungi(scheda(v))}>
              <i /><b>{v.nome}</b><span className={`chip ${v.online ? 'ok' : ''}`}>{gia(v) ? 'Aggiunto' : v.online ? 'Aggiungi' : 'Non in linea'}</span>
            </button>
          ))}
        </div>
      ) : <p className="dc-vuoto">Nessun dispositivo trovato in questo account.</p>)}
    </Sez>
  )
}
