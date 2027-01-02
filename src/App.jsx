import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, DoorOpen, LogOut, Moon, Settings, ShieldCheck, ShieldOff, Sun, ReceiptEuro, Unplug, Workflow } from 'lucide-react'
import { attivo, SCENARI } from './lib/casa.js'
import { useCasa } from './lib/useCasa.js'
import { Finestra } from './ui/Base.jsx'
import Dispositivo from './ui/Dispositivo.jsx'
import { Pillole, pillolaMeteo, pillole } from './ui/Stato.jsx'
import Meteo, { fuoriVero, useMeteo } from './ui/Meteo.jsx'
import Regola from './ui/Regola.jsx'
import Pannello from './ui/Pannello.jsx'
import Gestisci, { FormDispositivo, FormStanza } from './ui/Gestisci.jsx'
import Accesso from './ui/Accesso.jsx'
import { server } from './lib/server.js'
import Scene from './ui/Scene.jsx'
import { ascolta, faseAllarme, inserisciAllarme, leggiRegole, panico, statoMotore } from './lib/scene.js'
import Panico from './ui/Panico.jsx'
import Casa3D from './tre/Casa3D.jsx'
import Bollette from './ui/Bollette.jsx'
import Diario from './ui/Diario.jsx'
import { analisi } from '../supabase/functions/bollette/conti.js'
import { useGuasti } from './lib/diario.js'
import useTv from './lib/useTv.js'
import { cielo } from '../supabase/functions/scene/meteo.js'
import logo from '../public/icona-192.png?inline'

const SCENE = { esco: LogOut, rientro: DoorOpen, notte: Moon, giorno: Sun }

export default function App() {
  const c = useCasa()
  useEffect(() => {
    const niente = (e) => e.preventDefault() // niente zoom della pagina: si ingrandisce solo la casa
    document.addEventListener('gesturestart', niente, { passive: false })
    const ritorno = new URLSearchParams(location.search), esito = ritorno.get('ewelink'), st = ritorno.get('smartthings')
    if (st) {
      history.replaceState(null, '', location.pathname)
      c.mostra({ testo: { ok: 'SmartThings collegato', scaduto: 'Accesso SmartThings scaduto. Riprova dalle impostazioni.' }[st] ?? 'SmartThings non collegato. Riprova dalle impostazioni.' })
    }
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
  const [scene, setScene] = useState(false)
  const [motore, setMotore] = useState(null)
  const rileggi = useCallback(() => statoMotore().then(setMotore, () => {}), [])
  useEffect(() => {
    rileggi()
    leggiRegole().catch(() => {}) // cosi' "Scene" si apre gia' piena
    const torna = () => !document.hidden && rileggi()
    document.addEventListener('visibilitychange', torna)
    const via = ascolta((d) => setMotore((m) => ({ ...m, ...d })))
    return () => { via(); document.removeEventListener('visibilitychange', torna) }
  }, [rileggi])
  const allarme = faseAllarme(motore?.allarme)
  const Scudo = allarme.acceso ? ShieldCheck : ShieldOff
  const [aspetta, setAspetta] = useState(false)
  const [, batti] = useState(0)
  // il conto alla rovescia scorre; alla fine si chiede al server com'e' andata
  useEffect(() => {
    const a = motore?.allarme
    const conta = () => a?.fase === 'ingresso' || (a?.fase === 'inserito' && Date.now() < a.dal + 1000) // solo durante il conto
    if (!conta()) return
    const t = setInterval(() => { batti((n) => n + 1); if (!conta()) clearInterval(t); if (a.fase === 'ingresso' && Date.now() > a.scade + 1500) rileggi() }, 1000)
    return () => clearInterval(t)
  }, [motore, rileggi])
  const cambiaAllarme = async () => {
    setAspetta(true)
    try {
      if (!allarme.acceso && !(await leggiRegole()).allarme.sensori.length) setScene(true) // prima va detto cosa controllare
      else { await inserisciAllarme(!allarme.acceso); await rileggi() }
    } catch (e) { c.mostra({ testo: e.message }) }
    setAspetta(false)
  }
  const lanciaPanico = async () => {
    try {
      const { falliti } = await panico()
      c.mostra({ testo: falliti.length ? `Panico: ${falliti.join('; ')}` : 'Panico: sirena e luci attivate' }); await rileggi()
    } catch (e) { c.mostra({ testo: e.message }) }
  }
  const [fuoco, setFuoco] = useState(null)
  const tvAccesa = useTv(!!c.casa?.dispositivi.some((x) => x.tipo === 'tv'))
  const [gruppo, setGruppo] = useState(null)
  const [fatto, setFatto] = useState(null)
  const spunta = useRef()
  const lancia = (s) => { c.scenario(s); setFatto(s.id); clearTimeout(spunta.current); spunta.current = setTimeout(() => setFatto(null), 1600) }
  const lista = useRef()
  useEffect(() => { lista.current?.scrollTo({ top: 0 }) }, [fuoco])

  const x = casa.dispositivi.find((d) => d.id === aperto)
  const stanza = casa.stanze.find((s) => s.id === fuoco)
  const nomeStanza = (id) => casa.stanze.find((s) => s.id === id)?.nome
  const meteo = useMeteo(casa.meteo)
  const stato = pillole(stanza ? casa.dispositivi.filter((d) => d.stanza === fuoco) : casa.dispositivi)
  if (!stanza) stato.unshift(pillolaMeteo(meteo, fuoriVero(casa)))
  const [diario, setDiario] = useState(false)
  const [bollette, setBollette] = useState(false)
  const guasti = useGuasti(casa.dispositivi)
  if (!stanza && guasti?.length) stato.unshift({ tipo: 'guasti', nome: 'Da controllare', Icona: Unplug, su: false, classe: 'allerta l1', testo: guasti.length === 1 ? guasti[0].x.nome : `${guasti.length} apparecchi`, voci: [] })
  if (!stanza) { const g = analisi(casa.energia, Date.now())?.giorno; stato.push({ tipo: 'bollette', nome: 'Bollette', Icona: ReceiptEuro, su: false, testo: g ? `circa ${g.totale.toLocaleString('it-IT', { style: 'currency', currency: 'EUR' })} al giorno` : 'Aggiungi la prima', voci: [] }) }
  const scelto = stato.find((v) => v.tipo === gruppo)

  // con l'allarme scattato le sirene lampeggiano subito, senza aspettare la lettura
  const inAllarme = motore?.allarme?.fase === 'scattato'
  const vera = inAllarme ? { ...casa, dispositivi: casa.dispositivi.map((d) => (d.tipo === 'sirena' ? { ...d, stato: { ...d.stato, suona: true } } : d)) } : casa

  const sezioni = (stanza ? [stanza] : casa.stanze)
    .map((s) => ({ s, suoi: casa.dispositivi.filter((d) => d.stanza === s.id) }))
    .filter((v) => stanza || v.suoi.length)

  return (
    <>
      <div className={`app ${casa.pianta ? '' : 'senza3d'} ${stanza ? 'instanza' : ''}`}>
        <header className="testata">
          <h1 key={fuoco ?? ''}>{stanza?.nome ?? 'Casa'}</h1>
          <button className={`tondo vetro ${allarme.acceso ? 'armato' : ''}`} aria-label={`Scene e allarme: ${allarme.testo}`} onClick={() => setScene(true)}>{allarme.acceso ? <ShieldCheck className="ico" aria-hidden /> : <Workflow className="ico" aria-hidden />}</button>
          <button className="tondo vetro" aria-label="Impostazioni" onClick={() => setGestisci(true)}><Settings className="ico" aria-hidden /></button>
          <Pillole key={`p${fuoco}`} lista={stato} apri={(t) => (t === 'guasti' ? setDiario(true) : t === 'bollette' ? setBollette(true) : setGruppo(t))} />
        </header>

        {casa.pianta && <main className="palco"><Casa3D casa={vera} fuoco={fuoco} setFuoco={setFuoco} comanda={c.comanda} apri={setAperto} tvAccesa={tvAccesa} piove={!!meteo && ['pioggia', 'temporale'].includes(cielo(meteo.ora.codice).tipo)} /></main>}

        <Pannello
          testa={<>
            <div className="riga-allarme">
            <button className={`antifurto ${allarme.acceso ? 'armato' : ''}`} disabled={!motore?.allarme || aspetta} onClick={cambiaAllarme}>
              <Scudo className="ico" aria-hidden />
              <b aria-live="polite">{allarme.urgente || allarme.testo.startsWith('Si ') ? allarme.testo : allarme.acceso ? 'Allarme inserito' : 'Allarme spento'}</b>
              <span>{allarme.acceso ? 'Disinserisci' : 'Inserisci'}</span>
            </button>
            <Panico parte={lanciaPanico} avvisa={(testo) => c.mostra({ testo })} />
            </div>
            <div className="scenari" role="group" aria-label="Scenari">
              {SCENARI.map((s) => { const Icona = SCENE[s.id]; const ok = fatto === s.id; return <button key={s.id} className={`scena ${s.id} ${ok ? 'fatto' : ''}`} onClick={() => lancia(s)}><span>{ok ? <Check className="ico" aria-hidden /> : <Icona className="ico" aria-hidden />}</span>{s.nome}</button> })}
            </div>
          </>}>
          <div className="lista" ref={lista}>
            <div className="cambio" key={fuoco ?? ''}>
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

      {gruppo === 'meteo' && !x && <Meteo casa={casa} meteo={meteo} salva={c.salvaMeteo} chiudi={() => setGruppo(null)} />}

      {scelto && gruppo !== 'meteo' && !x && (
        <Finestra titolo={scelto.nome} sotto={stanza?.nome ?? 'Tutta la casa'} chiudi={() => setGruppo(null)}>
          <div className="pila">
            <div className="tessere">{scelto.voci.map((d) => <Dispositivo key={d.id} x={d} comanda={c.comanda} apri={setAperto} />)}</div>
            {scelto.tipo === 'luce' && scelto.su && <button className="btn" onClick={() => c.invia(scelto.voci.filter(attivo).map((l) => ({ id: l.id, patch: { on: false } })))}>Spegni tutte</button>}
          </div>
        </Finestra>
      )}

      {x && <Finestra fissa={x.tipo === 'alexa'} titolo={x.nome} sotto={`${nomeStanza(x.stanza)} · ${x.app}`} chiudi={() => setAperto(null)}><Regola x={x} energia={casa.energia} salvaEnergia={c.salvaEnergia} comanda={c.comanda} ferma={c.ferma} prova={c.prova} regolaCorsa={c.regolaCorsa} consumo={casa.dispositivi.find((d) => d.misura === x.id)?.stato} /></Finestra>}

      {scene && <Scene casa={casa} motore={motore} rileggi={rileggi} mostra={c.mostra} diario={() => { setScene(false); setDiario(true) }} chiudi={() => setScene(false)} />}

      {bollette && <Bollette energia={casa.energia} contatore={casa.dispositivi.find((d) => d.tipo === 'contatore')} salva={c.salvaEnergia} mostra={c.mostra} chiudi={() => setBollette(false)} />}
      {diario && <Diario guasti={guasti} mostra={c.mostra} chiudi={() => setDiario(false)} />}

      {gestisci && (
        <Finestra titolo="Impostazioni" larga nascosta={!!form} chiudi={() => setGestisci(false)}>
          <Gestisci casa={casa} modifica={setForm} diario={() => { setGestisci(false); setDiario(true) }} bollette={() => { setGestisci(false); setBollette(true) }} esci={() => server.auth.signOut({ scope: 'local' })} />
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
