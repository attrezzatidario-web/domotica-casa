import { useEffect, useRef, useState } from 'react'
import { DoorOpen, LogOut, Moon, Settings, Sun } from 'lucide-react'
import { attivo, inBreve, SCENARI, statoStanza, gradi } from './lib/casa.js'
import { useCasa } from './lib/useCasa.js'
import { Finestra } from './ui/Base.jsx'
import Dispositivo from './ui/Dispositivo.jsx'
import Regola from './ui/Regola.jsx'
import Pannello from './ui/Pannello.jsx'
import Gestisci, { FormDispositivo, FormStanza } from './ui/Gestisci.jsx'
import Accesso from './ui/Accesso.jsx'
import { server } from './lib/server.js'
import Casa3D from './tre/Casa3D.jsx'
import logo from '../public/icona-192.png?inline'

const SCENE = { esco: LogOut, rientro: DoorOpen, notte: Moon, giorno: Sun }

export default function App() {
  const c = useCasa()
  useEffect(() => {
    const niente = (e) => e.preventDefault() // niente zoom della pagina: si ingrandisce solo la casa
    document.addEventListener('gesturestart', niente, { passive: false })
    const esito = new URLSearchParams(location.search).get('ewelink')
    if (esito) {
      history.replaceState(null, '', location.pathname)
      c.mostra({ testo: { ok: 'eWeLink collegato: ora cerca i dispositivi nelle impostazioni', scaduto: 'Accesso eWeLink scaduto. Riprova dalle impostazioni.' }[esito] ?? 'eWeLink non collegato. Riprova dalle impostazioni.' })
    }
    return () => document.removeEventListener('gesturestart', niente)
  }, [])
  return c.casa && c.accesso === 'dentro' ? <Dentro c={c} /> : <Accesso logo={logo} stato={c.accesso} riprova={c.carica} />
}

function Dentro({ c }) {
  const { casa } = c
  const [aperto, setAperto] = useState(null)
  const [form, setForm] = useState(null)
  const [gestisci, setGestisci] = useState(false)
  const [fuoco, setFuoco] = useState(null)
  const [su, setSu] = useState(false)
  const lista = useRef()
  useEffect(() => { lista.current?.scrollTo({ top: 0 }) }, [fuoco])

  const x = casa.dispositivi.find((d) => d.id === aperto)
  const stanza = casa.stanze.find((s) => s.id === fuoco)
  const nomeStanza = (id) => casa.stanze.find((s) => s.id === id)?.nome
  const temp = stanza && statoStanza(casa, stanza.id).temp

  const sezioni = (stanza ? [stanza] : casa.stanze)
    .map((s) => ({ s, suoi: casa.dispositivi.filter((d) => d.stanza === s.id) }))
    .filter((v) => stanza || v.suoi.length)

  return (
    <>
      <div className={`app ${casa.pianta ? '' : 'senza3d'}`}>
        <header className="testata">
          <div key={fuoco ?? ''}>
            <h1>{stanza?.nome ?? 'Casa'}</h1>
            <p>{stanza ? (temp != null ? `${gradi(temp)} in stanza` : inBreve({ dispositivi: casa.dispositivi.filter((d) => d.stanza === fuoco) })) : inBreve(casa)}</p>
          </div>
          <button className="tondo vetro" aria-label="Impostazioni" onClick={() => setGestisci(true)}><Settings className="ico" aria-hidden /></button>
        </header>

        {casa.pianta && <main className="palco"><Casa3D casa={casa} fuoco={fuoco} setFuoco={setFuoco} comanda={c.comanda} apri={setAperto} /></main>}

        <Pannello su={su} setSu={setSu}
          testa={
            <div className="scenari" role="group" aria-label="Scenari">
              {SCENARI.map((s) => { const Icona = SCENE[s.id]; return <button key={s.id} className={`scena ${s.id}`} onClick={() => c.scenario(s)}><span><Icona className="ico" aria-hidden /></span>{s.nome}</button> })}
            </div>
          }>
          <div className="lista" ref={lista}>
            {!casa.pianta && !stanza && casa.stanze.length === 0 && <p className="vuoto">Crea la prima stanza dalle impostazioni.</p>}
            {sezioni.map(({ s, suoi }) => {
              const accese = suoi.filter((d) => d.tipo === 'luce' && attivo(d))
              return (
                <section key={s.id} aria-label={s.nome}>
                  <div className="sez">
                    <h2>{stanza ? 'Dispositivi' : s.nome}</h2>
                    {accese.length > 0 && <button className="testo" onClick={() => c.invia(accese.map((l) => ({ id: l.id, patch: { on: false } })))}>Spegni luci</button>}
                  </div>
                  {suoi.length
                    ? <div className="tessere">{suoi.map((d) => <Dispositivo key={d.id} x={d} comanda={c.comanda} apri={setAperto} />)}</div>
                    : <p className="vuoto">Nessun dispositivo qui.</p>}
                </section>
              )
            })}
            {c.nota && <p className="vuoto nota">{c.nota}</p>}
          </div>
        </Pannello>
      </div>

      <div role="status">
        {c.avviso && (
          <div className="avviso vetro" key={c.avviso.testo}>
            <span>{c.avviso.testo}</span>{c.avviso.annulla && <button className="testo" onClick={c.avviso.annulla}>Annulla</button>}
          </div>
        )}
      </div>

      {x && <Finestra titolo={x.nome} sotto={`${nomeStanza(x.stanza)} · ${x.app}`} chiudi={() => setAperto(null)}><Regola x={x} comanda={c.comanda} ferma={c.ferma} /></Finestra>}

      {gestisci && (
        <Finestra titolo="Impostazioni" larga nascosta={!!form} chiudi={() => setGestisci(false)}>
          <Gestisci casa={casa} modifica={setForm} esci={() => server.auth.signOut()} />
        </Finestra>
      )}
      {form?.dispositivo && (
        <Finestra titolo={form.dispositivo.id ? form.dispositivo.nome : 'Nuovo dispositivo'} chiudi={() => setForm(null)}>
          <FormDispositivo x={form.dispositivo} casa={casa} salva={(v) => { c.salvaDispositivo(v); setForm(null) }} elimina={(v) => { c.eliminaDispositivo(v); setForm(null) }} />
        </Finestra>
      )}
      {form?.stanza && (
        <Finestra titolo={form.stanza.id ? form.stanza.nome : 'Nuova stanza'} chiudi={() => setForm(null)}>
          <FormStanza s={form.stanza} casa={casa} salva={(v) => { c.salvaStanza(v); setForm(null) }} elimina={(v) => { c.eliminaStanza(v); setForm(null) }} />
        </Finestra>
      )}
    </>
  )
}
