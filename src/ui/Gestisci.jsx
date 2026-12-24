import { useState } from 'react'
import { ChevronRight, Plus } from 'lucide-react'
import { APP, TIPI } from '../lib/casa.js'
import { ICONE } from './Dispositivo.jsx'

export default function Gestisci({ casa, modifica }) {
  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight">Gestisci</h1>
      <p className="mt-1 text-tenue">Aggiungi, rinomina e sposta stanze e dispositivi.</p>
      <div className="mt-6 space-y-7">
        {casa.stanze.map((s) => (
          <section key={s.id}>
            <button className="flex min-h-11 items-center gap-1 text-lg font-semibold" onClick={() => modifica({ stanza: s })}>
              {s.nome} <ChevronRight size={18} className="text-tenue" aria-label="Modifica stanza" />
            </button>
            <ul className="overflow-hidden rounded-2xl bg-piano">
              {casa.dispositivi.filter((x) => x.stanza === s.id).map((x) => {
                const Icona = ICONE[x.tipo]
                return (
                  <li key={x.id} className="border-b border-incavo">
                    <button className="flex min-h-14 w-full items-center gap-3 px-4 text-left active:bg-incavo" onClick={() => modifica({ dispositivo: x })}>
                      <Icona size={20} strokeWidth={1.75} aria-hidden />
                      <span className="flex-1 truncate">{x.nome}</span>
                      <span className="text-sm text-tenue">{x.app}</span>
                    </button>
                  </li>
                )
              })}
              <li>
                <button className="flex min-h-14 w-full items-center gap-3 px-4 text-left text-tenue active:bg-incavo"
                  onClick={() => modifica({ dispositivo: { nome: '', tipo: 'luce', stanza: s.id, app: APP[0], pref: false } })}>
                  <Plus size={20} strokeWidth={1.75} aria-hidden /> Aggiungi dispositivo
                </button>
              </li>
            </ul>
          </section>
        ))}
        <button className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-testo font-semibold text-fondo active:opacity-70" onClick={() => modifica({ stanza: { nome: '' } })}>
          <Plus size={20} aria-hidden /> Nuova stanza
        </button>
      </div>
    </>
  )
}

function Elimina({ testo, fai }) {
  const [sicuro, setSicuro] = useState(false)
  return (
    <button type="button" className="h-12 w-full rounded-xl font-medium text-rosso" onClick={() => (sicuro ? fai() : setSicuro(true))}>
      {sicuro ? 'Tocca ancora per eliminare' : testo}
    </button>
  )
}
const Salva = () => <button className="h-14 w-full rounded-2xl bg-testo font-semibold text-fondo active:opacity-70">Salva</button>
const Campo = ({ nome, children }) => <label className="block"><span className="mb-1.5 block text-sm text-tenue">{nome}</span>{children}</label>

export function FormDispositivo({ x, casa, salva, elimina }) {
  const [v, setV] = useState(x)
  const su = (k) => (e) => setV({ ...v, [k]: e.target.value })
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); const nome = v.nome.trim(); if (nome) salva({ ...v, nome }) }}>
      <Campo nome="Nome"><input className="campo" required maxLength={30} value={v.nome} onChange={su('nome')} /></Campo>
      <Campo nome="Tipo"><select className="campo" value={v.tipo} onChange={su('tipo')}>{Object.entries(TIPI).map(([k, t]) => <option key={k} value={k}>{t.nome}</option>)}</select></Campo>
      <Campo nome="Stanza"><select className="campo" value={v.stanza} onChange={su('stanza')}>{casa.stanze.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}</select></Campo>
      <Campo nome="App attuale"><select className="campo" value={v.app} onChange={su('app')}>{APP.map((a) => <option key={a}>{a}</option>)}</select></Campo>
      <label className="flex min-h-12 items-center justify-between">
        Mostra nei preferiti
        <input type="checkbox" className="size-6 accent-(--testo)" checked={v.pref} onChange={(e) => setV({ ...v, pref: e.target.checked })} />
      </label>
      <Salva />
      {x.id && <Elimina testo="Elimina dispositivo" fai={() => elimina(x.id)} />}
    </form>
  )
}

export function FormStanza({ s, casa, salva, elimina }) {
  const [nome, setNome] = useState(s.nome)
  const piena = casa.dispositivi.some((x) => x.stanza === s.id)
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (nome.trim()) salva({ ...s, nome: nome.trim() }) }}>
      <Campo nome="Nome"><input className="campo" required maxLength={24} value={nome} onChange={(e) => setNome(e.target.value)} /></Campo>
      <Salva />
      {s.id && (piena
        ? <p className="text-center text-sm text-tenue">Per eliminarla, sposta prima i suoi dispositivi.</p>
        : <Elimina testo="Elimina stanza" fai={() => elimina(s.id)} />)}
    </form>
  )
}
