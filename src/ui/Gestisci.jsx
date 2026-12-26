import { useState } from 'react'
import { Pencil, Plus } from 'lucide-react'
import { APP, TIPI } from '../lib/casa.js'
import { icona } from './Dispositivo.jsx'
import { Sez, Titolo } from './Base.jsx'
import Collega from './Collega.jsx'

export default function Gestisci({ casa, modifica, esci }) {
  return (
    <>
      <section className="phead">
        <p className="eyebrow">Stanze e dispositivi</p>
        <Titolo>Gestisci</Titolo>
        <div className="dc-scenari" style={{ display: 'flex' }}>
          <button className="btn white" style={{ flexDirection: 'row', height: 52, padding: '0 24px', fontSize: 15 }} onClick={() => modifica({ stanza: { nome: '' } })}><Plus className="dc-ico" aria-hidden /> Nuova stanza</button>
        </div>
      </section>
      <div className="grid2">
        {casa.stanze.map((s) => (
          <Sez key={s.id} className="card">
            <div className="card-h"><h3>{s.nome}</h3>
              <button className="btn sm" style={{ height: 44 }} aria-label={`Modifica ${s.nome}`} onClick={() => modifica({ stanza: s })}><Pencil size={15} aria-hidden /> Modifica</button>
            </div>
            <div className="dc-voci">
              {casa.dispositivi.filter((x) => x.stanza === s.id).map((x, n) => {
                const Icona = icona(x)
                return (
                  <button key={x.id} className="row" style={{ '--n': n }} onClick={() => modifica({ dispositivo: x })}>
                    <Icona className="dc-ico" aria-hidden /><b>{x.nome}</b><span className="chip">{x.app}</span>
                  </button>
                )
              })}
              <button className="row dc-piu" onClick={() => modifica({ dispositivo: { nome: '', tipo: 'luce', stanza: s.id, app: APP[0], pref: false } })}>
                <Plus className="dc-ico" aria-hidden /><b>Aggiungi dispositivo</b>
              </button>
            </div>
          </Sez>
        ))}
        {['tuya', 'ewelink', 'hon'].map((m) => <Collega key={m} marca={m} casa={casa} aggiungi={(dispositivo) => modifica({ dispositivo })} />)}
      </div>
      <button className="btn dc-largo" onClick={esci}>Esci da questo dispositivo</button>
    </>
  )
}

function Elimina({ testo, fai }) {
  const [sicuro, setSicuro] = useState(false)
  return <button type="button" className="dc-elimina" onClick={() => (sicuro ? fai() : setSicuro(true))}>{sicuro ? 'Tocca ancora per eliminare' : testo}</button>
}
const Salva = () => <button className="btn primary dc-largo">Salva</button>
const Campo = ({ nome, children }) => <label className="fld"><small>{nome}</small>{children}</label>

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
      <Campo nome="Tipo"><select value={v.tipo} onChange={su('tipo')}>{Object.entries(TIPI).map(([k, t]) => <option key={k} value={k}>{t.nome}</option>)}</select></Campo>
      <Campo nome="Stanza"><select value={v.stanza} onChange={su('stanza')}>{casa.stanze.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}</select></Campo>
      <Campo nome="App attuale"><select value={v.app} onChange={su('app')}>{APP.map((a) => <option key={a}>{a}</option>)}</select></Campo>
      <label className="dc-si">Mostra nei preferiti<input type="checkbox" checked={v.pref} onChange={(e) => setV({ ...v, pref: e.target.checked })} /></label>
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
      {s.id && (piena ? <p className="dc-vuoto small">Per eliminarla, sposta prima i suoi dispositivi.</p> : <Elimina testo="Elimina stanza" fai={() => elimina(s.id)} />)}
    </form>
  )
}
