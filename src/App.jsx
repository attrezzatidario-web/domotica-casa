import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { DoorOpen, Download, LogOut, Moon, Search, Sun } from 'lucide-react'
import { attivo, gradi, riepilogo, SCENARI, statoStanza, TIPI } from './lib/casa.js'
import { useCasa } from './lib/useCasa.js'
import { Conta, Finestra, Sez, Titolo } from './ui/Base.jsx'
import Dispositivo from './ui/Dispositivo.jsx'
import Regola from './ui/Regola.jsx'
import Gestisci, { FormDispositivo, FormStanza } from './ui/Gestisci.jsx'
import Accesso from './ui/Accesso.jsx'
import { server } from './lib/server.js'
import Casa3D from './tre/Casa3D.jsx'
import logo from '../public/icona-192.png?inline'

const { KIT } = window
const SCENE = { esco: LogOut, rientro: DoorOpen, notte: Moon, giorno: Sun }
const MENU = [['casa', 'Casa'], ['stanze', 'Stanze'], ['gestisci', 'Gestisci']]
const LIVELLO = { casa: 0, tipo: 1, stanze: 2, stanza: 3, gestisci: 4 }
const INDICATORI = [
  ['luce', 'Luci accese', 'luci', 'Luci'],
  ['clima', 'Clima accesi', 'climi', 'Clima'],
  ['tapparella', 'Tapparelle aperte', 'tapparelle', 'Tapparelle'],
  ['sensore', 'Porte e finestre aperte', 'sensori', 'Porte e finestre'],
  ['elettrodomestico', 'Elettrodomestici attivi', 'elettrodomestici', 'Elettrodomestici'],
]

const saluto = () => { const h = new Date().getHours(); return h < 5 || h >= 18 ? 'Buonasera!' : h < 13 ? 'Buongiorno!' : 'Buon pomeriggio!' }
const oggi = () => { const t = new Date().toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' }); return t[0].toUpperCase() + t.slice(1) }

function Indicatore({ casa, tipo, nome, apri }) {
  const tutti = casa.dispositivi.filter((x) => x.tipo === tipo)
  const su = tutti.filter(attivo).length
  const tacche = Math.min(tutti.length, 14)
  const piene = Math.round((su / tutti.length) * tacche)
  return (
    <Sez come="button" className="kp" onClick={apri}>
      <small>{nome}</small>
      <b><Conta n={su} /></b>
      <span className="kp-viz segs" style={{ '--n': tacche }}>
        {Array.from({ length: tacche }, (_, i) => <i key={i} className={i < piene ? 'on' : ''} style={{ '--i': i }} />)}
        <em>{su} su {tutti.length}</em>
      </span>
    </Sez>
  )
}

function Stanza({ s, i, casa, apri }) {
  const { accese, chiarore, apertura, temp } = statoStanza(casa, s.id)
  return (
    <button className={`tile dc-stanza ${accese ? 'open' : ''}`} style={{ '--i': i }} onClick={apri}>
      <span className="dc-fin" aria-hidden>
        <i style={{ opacity: chiarore && 0.35 + chiarore * 0.65 }} />
        {apertura != null && <b style={{ transform: `scaleY(${1 - apertura / 100})` }} />}
      </span>
      <span className="tile-h"><span>{s.nome}</span>{temp != null && <em>{gradi(temp)}</em>}</span>
      <span className="tile-s">{accese ? (accese === 1 ? '1 luce accesa' : `${accese} luci accese`) : 'Luci spente'}</span>
    </button>
  )
}

export default function App() {
  const c = useCasa()
  useEffect(() => {
    const esito = new URLSearchParams(location.search).get('ewelink')
    if (!esito) return
    history.replaceState(null, '', location.pathname)
    c.mostra({ testo: { ok: 'eWeLink collegato: ora cerca i dispositivi in Gestisci', scaduto: 'Accesso eWeLink scaduto. Riprova da Gestisci.' }[esito] ?? 'eWeLink non collegato. Riprova da Gestisci.' })
  }, [])
  return c.casa && c.accesso === 'dentro' ? <Dentro c={c} /> : <Accesso logo={logo} stato={c.accesso} riprova={c.carica} />
}

function Dentro({ c }) {
  const { casa } = c
  const [via, setVia] = useState({ p: 'casa' })
  const [cerca, setCerca] = useState('')
  const [aperto, setAperto] = useState(null)
  const [form, setForm] = useState(null)
  const [fuoco, setFuoco] = useState(null)
  const punti = useRef({})

  const testo = cerca.trim().toLowerCase()
  const chiave = testo ? 'cerca' : via.p + (via.id ?? '')
  const vai = (p, id) => {
    punti.current[chiave] = scrollY
    const indietro = LIVELLO[p] < LIVELLO[via.p]
    setCerca('')
    setVia({ p, id, mossa: indietro ? 'pg-in pg-back' : 'pg-in', y: indietro ? punti.current[p + (id ?? '')] ?? 0 : 0 })
  }
  useLayoutEffect(() => { if (via.mossa) scrollTo(0, via.y) }, [via])
  useEffect(() => { KIT.navSync() }, [via])
  useEffect(() => {
    KIT.spotlight()
    document.fonts?.ready.then(() => KIT.navSync())
    if (window.top === window.self) KIT.pwa({ name: 'Casa', icon: logo })
    const niente = (e) => e.preventDefault()
    document.addEventListener('gesturestart', niente, { passive: false })
    return () => document.removeEventListener('gesturestart', niente)
  }, [])

  const x = casa.dispositivi.find((d) => d.id === aperto)
  const stanza = casa.stanze.find((s) => s.id === via.id)
  const nomeStanza = (id) => casa.stanze.find((s) => s.id === id)?.nome
  const schede = (lista, conStanza) => (
    <div className="dc-griglia">
      {lista.map((d, n) => <Dispositivo key={d.id} x={d} n={n} stanza={conStanza && nomeStanza(d.stanza)} comanda={c.comanda} apri={setAperto} />)}
    </div>
  )
  const stanze = <div className="tiles">{casa.stanze.map((s, i) => <Stanza key={s.id} s={s} i={i} casa={casa} apri={() => vai('stanza', s.id)} />)}</div>
  const spegni = (luci) => luci.some(attivo) && (
    <button className="btn sm" style={{ height: 44 }} onClick={() => c.invia(luci.filter(attivo).map((l) => ({ id: l.id, patch: { on: false } })))}>Spegni luci</button>
  )

  let pagina
  if (testo) {
    const trovati = casa.dispositivi.filter((d) => `${d.nome} ${nomeStanza(d.stanza)} ${d.app} ${TIPI[d.tipo].nome}`.toLowerCase().includes(testo))
    pagina = (
      <>
        <section className="phead"><p className="eyebrow">Ricerca</p><Titolo>Risultati</Titolo></section>
        <section className="card">{trovati.length ? schede(trovati, true) : <p className="dc-vuoto">Nessun dispositivo per «{cerca.trim()}». Prova con il nome della stanza.</p>}</section>
      </>
    )
  } else if (via.p === 'casa') {
    const preferiti = casa.dispositivi.filter((d) => d.pref)
    pagina = (
      <>
        <section className="phead">
          <p className="eyebrow">{oggi()}</p>
          <Titolo>{saluto()}</Titolo>
          <p className="psub">{riepilogo(casa)}</p>
          {c.nota && <p className="dc-demo">{c.nota}</p>}
          <div className="dc-scenari" role="group" aria-label="Scenari">
            {SCENARI.map((s, i) => { const Icona = SCENE[s.id]; return <button key={s.id} className="btn white" style={{ '--i': i }} onClick={() => c.scenario(s)}><Icona className="dc-ico" aria-hidden />{s.nome}</button> })}
          </div>
        </section>
        {casa.pianta && <section className="card dc-carta3d"><Casa3D casa={casa} fuoco={fuoco} setFuoco={setFuoco} comanda={c.comanda} apri={setAperto} /></section>}
        <Sez className="card">
          <div className="card-h"><h3>{fuoco ? nomeStanza(fuoco) : 'Preferiti'}</h3>{fuoco && spegni(casa.dispositivi.filter((d) => d.stanza === fuoco && d.tipo === 'luce'))}</div>
          {fuoco || preferiti.length ? schede(fuoco ? casa.dispositivi.filter((d) => d.stanza === fuoco) : preferiti, !fuoco) : <p className="dc-vuoto">Scegli i preferiti da Gestisci.</p>}
        </Sez>
        <div className="kps">
          {INDICATORI.filter(([t]) => casa.dispositivi.some((d) => d.tipo === t && d.stato.aperto !== null)).map(([t, nome]) => <Indicatore key={t} casa={casa} tipo={t} nome={nome} apri={() => vai('tipo', t)} />)}
        </div>
      </>
    )
  } else if (via.p === 'tipo') {
    const lista = casa.dispositivi.filter((d) => d.tipo === via.id)
    const nome = INDICATORI.find(([t]) => t === via.id)[3]
    pagina = (
      <>
        <section className="phead"><p className="eyebrow">Tutta la casa</p><Titolo>{nome}</Titolo></section>
        <nav className="crumbs" aria-label="Percorso"><button onClick={() => vai('casa')}>Casa</button><i>›</i><b>{nome}</b></nav>
        <section className="card"><div className="card-h"><h3>{lista.filter(attivo).length} su {lista.length} {['tapparella', 'sensore'].includes(via.id) ? 'aperte' : 'in uso'}</h3>{via.id === 'luce' && spegni(lista)}</div>{schede(lista, true)}</section>
      </>
    )
  } else if (via.p === 'stanza' && stanza) {
    const { suoi, luci, temp } = statoStanza(casa, stanza.id)
    pagina = (
      <>
        <section className="phead"><p className="eyebrow">{temp != null ? `Ora ${gradi(temp)} in stanza` : 'Stanza'}</p><Titolo>{stanza.nome}</Titolo></section>
        <nav className="crumbs" aria-label="Percorso"><button onClick={() => vai('stanze')}>Stanze</button><i>›</i><b>{stanza.nome}</b></nav>
        <section className="card">
          <div className="card-h"><h3>Dispositivi</h3>{spegni(luci)}</div>
          {suoi.length ? schede(suoi) : <p className="dc-vuoto">Nessun dispositivo qui. Aggiungilo da Gestisci.</p>}
        </section>
      </>
    )
  } else if (via.p === 'gestisci') pagina = <Gestisci casa={casa} modifica={setForm} esci={() => server.auth.signOut()} />
  else pagina = (
    <>
      <section className="phead"><p className="eyebrow">Scegli dove andare</p><Titolo>Stanze</Titolo><p className="psub">{riepilogo(casa)}</p></section>
      <section className="card">{casa.stanze.length ? stanze : <p className="dc-vuoto">Non ci sono stanze. Creane una da Gestisci.</p>}</section>
    </>
  )

  const attiva = { tipo: 'casa', stanza: 'stanze' }[via.p] ?? via.p
  const fatto = (fai) => (v) => { fai(v); setForm(null) }
  return (
    <>
      <div className="window">
        <header className="topbar">
          <a className="brand" href="#" onClick={(e) => { e.preventDefault(); vai('casa') }}>
            <span className="dc-mark"><img src={logo} alt="" /><span>Casa</span></span>
          </a>
          <nav className="nav" aria-label="Sezioni">
            <span className="nav-bubble" />
            {MENU.map(([p, nome], i) => <button key={p} className={`nav-tab ${attiva === p ? 'on' : ''}`} aria-current={attiva === p ? 'page' : undefined} style={{ '--i': i }} onClick={() => vai(p)}>{nome}</button>)}
          </nav>
          <div className="tools">
            <label className="gsearch"><Search aria-hidden /><input type="search" placeholder="Cerca…" aria-label="Cerca un dispositivo" value={cerca} onChange={(e) => setCerca(e.target.value)} /></label>
            <button className="tool" id="inst" hidden aria-label="Installa l'app"><Download aria-hidden /></button>
          </div>
        </header>
        <main key={chiave} className={`main io ${via.mossa ?? ''}`}>{pagina}</main>
      </div>

      <div role="status">
        {c.avviso && (
          <div className="toast dc-avviso" key={c.avviso.testo}>
            <span>{c.avviso.testo}</span>{c.avviso.annulla && <button onClick={c.avviso.annulla}>Annulla</button>}
          </div>
        )}
      </div>

      {x && <Finestra titolo={x.nome} sotto={`${nomeStanza(x.stanza)} · ${x.app}`} chiudi={() => setAperto(null)}><Regola x={x} comanda={c.comanda} ferma={c.ferma} /></Finestra>}
      {form?.dispositivo && (
        <Finestra titolo={form.dispositivo.id ? form.dispositivo.nome : 'Nuovo dispositivo'} chiudi={() => setForm(null)}>
          <FormDispositivo x={form.dispositivo} casa={casa} salva={fatto(c.salvaDispositivo)} elimina={fatto(c.eliminaDispositivo)} />
        </Finestra>
      )}
      {form?.stanza && (
        <Finestra titolo={form.stanza.id ? form.stanza.nome : 'Nuova stanza'} chiudi={() => setForm(null)}>
          <FormStanza s={form.stanza} casa={casa} salva={fatto(c.salvaStanza)} elimina={fatto(c.eliminaStanza)} />
        </Finestra>
      )}
    </>
  )
}
