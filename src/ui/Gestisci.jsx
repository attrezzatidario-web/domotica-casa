import { useState } from 'react'
import { ChevronRight, History, Plus, ReceiptEuro } from 'lucide-react'
import { APP, TIPI } from '../lib/casa.js'
import { icona } from './Dispositivo.jsx'
import Collega from './Collega.jsx'

export default function Gestisci({ casa, modifica, diario, bollette, esci }) {
  return (
    <div className="pila">
      <div className="elenco"><button className="riga" onClick={diario}><History className="ico" aria-hidden /><b>Diario della casa</b><ChevronRight className="ico freccia" aria-hidden /></button>
        <button className="riga" onClick={bollette}><ReceiptEuro className="ico" aria-hidden /><b>Bollette</b><ChevronRight className="ico freccia" aria-hidden /></button></div>
      {casa.stanze.map((s) => (
        <section key={s.id}>
          <div className="sez">
            <h2>{s.nome}</h2>
            <button className="testo" aria-label={`Rinomina ${s.nome}`} onClick={() => modifica({ stanza: s })}>Modifica</button>
          </div>
          <div className="elenco">
            {casa.dispositivi.filter((x) => x.stanza === s.id).map((x) => {
              const Icona = icona(x)
              return (
                <button key={x.id} className="riga" onClick={() => modifica({ dispositivo: x })}>
                  <Icona className="ico" aria-hidden /><b>{x.nome}</b><small>{x.app}</small><ChevronRight className="ico freccia" aria-hidden />
                </button>
              )
            })}
            <button className="riga piu" onClick={() => modifica({ dispositivo: { nome: '', tipo: 'luce', stanza: s.id, app: APP[0], pref: false } })}>
              <Plus className="ico" aria-hidden /><b>Aggiungi dispositivo</b>
            </button>
          </div>
        </section>
      ))}
      <button className="btn" onClick={() => modifica({ stanza: { nome: '' } })}>Nuova stanza</button>
      {['tuya', 'ewelink', 'hon', 'smartthings'].map((m) => <Collega key={m} marca={m} casa={casa} aggiungi={(dispositivo) => modifica({ dispositivo })} />)}
      <button className="btn rosso" onClick={esci}>Esci da questo dispositivo</button>
    </div>
  )
}

function Elimina({ testo, fai }) {
  const [sicuro, setSicuro] = useState(false)
  return <button type="button" className="btn rosso" onClick={() => (sicuro ? fai() : setSicuro(true))}>{sicuro ? 'Tocca ancora per eliminare' : testo}</button>
}
const Salva = () => <button className="btn pieno">Salva</button>
const Campo = ({ nome, children }) => <label className="campo"><small>{nome}</small>{children}</label>

export function FormDispositivo({ x, casa, salva, elimina }) {
  const { posti, ...solo } = x
  const messo = (id) => { const p = posti?.liberi.find((q) => q.id === id); return p && { id, nome: p.nome, stanza: p.stanza, punto: p.punto, pref: p.pref } }
  const [posto, setPosto] = useState(posti?.scelto ?? '')
  const [v, setV] = useState({ ...solo, ...messo(posto) })
  const metti = (e) => { setPosto(e.target.value); setV({ ...solo, ...messo(e.target.value) }) }
  const su = (k) => (e) => setV({ ...v, [k]: e.target.value })
  return (
    <form onSubmit={(e) => { e.preventDefault(); const nome = v.nome.trim(); if (nome) salva({ ...v, nome }) }}>
      {posti?.liberi.length > 0 && (
        <Campo nome={`Qual è "${x.nome}"?`}>
          <select required value={posto} onChange={metti}>
            <option value="" disabled>Scegli…</option>
            {posti.liberi.map((p) => <option key={p.id} value={p.id}>{p.nome} ({casa.stanze.find((s) => s.id === p.stanza)?.nome})</option>)}
            <option value="nuovo">Nessuno di questi</option>
          </select>
        </Campo>
      )}
      <Campo nome="Nome"><input required maxLength={30} value={v.nome} onChange={su('nome')} /></Campo>
      {['luce', 'tapparella', 'clima', 'presa'].includes(v.tipo) && <Campo nome="Altri nomi per Alexa, separati da virgola"><input maxLength={120} value={v.detto ?? ''} onChange={su('detto')} placeholder="lampada 1, luce del divano" /></Campo>}
      <Campo nome="Tipo"><select value={v.tipo} onChange={su('tipo')}>{Object.entries(TIPI).map(([k, t]) => <option key={k} value={k}>{t.nome}</option>)}</select></Campo>
      <Campo nome="Stanza"><select value={v.stanza} onChange={su('stanza')}>{casa.stanze.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}</select></Campo>
      <Campo nome="App attuale"><select value={v.app} onChange={su('app')}>{APP.map((a) => <option key={a}>{a}</option>)}</select></Campo>
      <Salva />
      {x.id && <Elimina testo="Elimina dispositivo" fai={() => elimina(x.id)} />}
    </form>
  )
}

export function FormStanza({ s, casa, salva, elimina }) {
  const [nome, setNome] = useState(s.nome)
  const piena = casa.dispositivi.some((x) => x.stanza === s.id)
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (nome.trim()) salva({ ...s, nome: nome.trim() }) }}>
      <Campo nome="Nome"><input required maxLength={24} value={nome} onChange={(e) => setNome(e.target.value)} /></Campo>
      <Salva />
      {s.id && (piena ? <p className="vuoto">Per eliminarla, sposta prima i suoi dispositivi.</p> : <Elimina testo="Elimina stanza" fai={() => elimina(s.id)} />)}
    </form>
  )
}
