import { useEffect, useState } from 'react'
import { Cloud, CloudFog, CloudLightning, CloudRain, CloudSnow, CloudSun, Droplets, LocateFixed, Sun } from 'lucide-react'
import { benessere, cielo, consigli, ESTERNO, muro, previsioni, rischioMuffa, scarto, urlPrevisioni } from '../../supabase/functions/scene/meteo.js'
import { COLORI, perGiorni } from '../../supabase/functions/scene/allerta.js'
import { gradi } from '../lib/casa.js'
import { server } from '../lib/server.js'
import { Finestra } from './Base.jsx'

export const CIELO = { sole: Sun, velato: CloudSun, nuvole: Cloud, nebbia: CloudFog, pioggia: CloudRain, neve: CloudSnow, temporale: CloudLightning }

const termometri = (casa) => casa.dispositivi.filter((x) => x.tipo === 'termometro')
export const fuoriVero = (casa) => termometri(casa).find((x) => ESTERNO.test(x.nome) && x.stato.temp != null)?.stato ?? null

// le previsioni si chiedono quando si apre l'app, tornandoci e ogni 15 minuti
export function useMeteo(luogo) {
  const [meteo, setMeteo] = useState(null)
  useEffect(() => {
    if (!luogo) return setMeteo(null)
    let vivo = true, ultima = 0
    const leggi = async () => {
      if (document.hidden || Date.now() - ultima < 10 * 60000) return
      try {
        const p = previsioni(await (await fetch(urlPrevisioni(luogo))).json(), Date.now())
        if (vivo && p) { ultima = Date.now(); setMeteo((v) => ({ ...p, allerta: v?.allerta })) }
        // l'allerta la prepara il server, che legge il bollettino
        const { data } = await server.from('letture').select('dati').order('t', { ascending: false }).limit(1)
        const d = data?.[0]?.dati?.allerta
        if (vivo && d?.punto === `${luogo.lat},${luogo.lon}`) setMeteo((v) => v && { ...v, allerta: d })
      } catch { /* senza rete resta l'ultima */ }
    }
    leggi()
    const giro = setInterval(leggi, 60000)
    document.addEventListener('visibilitychange', leggi)
    return () => { vivo = false; clearInterval(giro); document.removeEventListener('visibilitychange', leggi) }
  }, [luogo?.lat, luogo?.lon])
  return meteo
}

const g1 = (n) => gradi(Math.round(n * 10) / 10)
const ora = (t) => new Date(t).toLocaleTimeString('it-IT', { hour: '2-digit' })
const giorno = (t, i) => (i === 0 ? 'Oggi' : new Date(t).toLocaleDateString('it-IT', { weekday: 'long' }))
const orario = (t) => new Date(t).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })

// due righe nelle ultime 24 ore: misurato (piena) e previsto o umidita' (tratteggiata)
function Grafico({ punti, nome }) {
  const tutti = punti.flatMap((p) => [p.a, p.b]).filter((v) => v != null)
  if (punti.length < 3) return null
  const min = Math.min(...tutti) - 0.5, max = Math.max(...tutti) + 0.5, da = punti[0].t, lungo = punti.at(-1).t - da || 1
  const linea = (k) => punti.filter((p) => p[k] != null).map((p) => `${(((p.t - da) / lungo) * 300).toFixed(1)},${(70 - ((p[k] - min) / (max - min)) * 70).toFixed(1)}`).join(' ')
  return (
    <figure className="grafico">
      <figcaption>{nome}<span>{g1(min + 0.5)} – {g1(max - 0.5)}</span></figcaption>
      <svg viewBox="-2 -2 304 74" preserveAspectRatio="none" role="img" aria-label={`${nome}, ultime 24 ore`}>
        <polyline className="previsto" points={linea('b')} /><polyline points={linea('a')} />
      </svg>
    </figure>
  )
}

function Posizione({ salva }) {
  const [nome, setNome] = useState('')
  const [trovati, setTrovati] = useState(null)
  const [errore, setErrore] = useState('')
  const cerca = async (e) => {
    e.preventDefault(); setErrore('')
    try {
      const j = await (await fetch('https://geocoding-api.open-meteo.com/v1/search?' + new URLSearchParams({ name: nome.trim(), language: 'it', count: 6, countryCode: 'IT' }))).json()
      setTrovati(j.results ?? [])
    } catch { setErrore('Ricerca non riuscita. Controlla la connessione.') }
  }
  // due decimali bastano al meteo (circa un chilometro) e non dicono dove abiti di preciso
  const arrotonda = (n) => Math.round(n * 100) / 100
  const qui = () => navigator.geolocation.getCurrentPosition(
    ({ coords }) => salva({ lat: arrotonda(coords.latitude), lon: arrotonda(coords.longitude), luogo: 'Casa' }),
    () => setErrore('Posizione non disponibile: scrivi il nome del comune.'))
  return (
    <div className="pila">
      <p className="vuoto">Dov'è l'appartamento? Scrivi il comune.</p>
      <form onSubmit={cerca}>
        <label className="campo"><input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Comune" aria-label="Comune" required /></label>
        <button className="btn pieno">Cerca</button>
      </form>
      {trovati && (trovati.length ? <div className="elenco">{trovati.map((r) => <button key={r.id} className="riga" onClick={() => salva({ lat: arrotonda(r.latitude), lon: arrotonda(r.longitude), luogo: r.name })}><b>{r.name}</b><small>{r.admin2 ?? r.admin1}</small></button>)}</div> : <p className="vuoto">Nessun comune trovato.</p>)}
      <button className="btn" onClick={qui}><LocateFixed className="ico" aria-hidden />&nbsp;Sono a casa: usa la mia posizione</button>
      <p className="errore" role="alert">{errore}</p>
    </div>
  )
}

// comfort della stanza e, se fuori fa piu' freddo, quanto e' umido sui muri
function giudizio(stato, esterna) {
  const muffa = rischioMuffa(stato, esterna), b = muffa ? { testo: 'Rischio muffa', livello: 2 } : benessere(stato)
  return <small className={`livello${b.livello}`}>{b.testo}{esterna < stato.temp ? ` · muri freddi ${muro(stato, esterna).um}%` : ''}</small>
}

export default function Meteo({ casa, meteo, salva, chiudi }) {
  const luogo = casa.meteo
  const [cambia, setCambia] = useState(false)
  const [letture, setLetture] = useState([])
  useEffect(() => {
    server.from('letture').select('dati, t').gte('t', new Date(Date.now() - 86400000).toISOString()).order('t').then(({ data }) => setLetture((data ?? []).map((r) => ({ ...r.dati, t: Date.parse(r.t) }))), () => {})
  }, [])

  if (!luogo || cambia) return <Finestra titolo="Meteo di casa" chiudi={chiudi}><Posizione salva={(v) => { salva(v); setCambia(false) }} /></Finestra>

  const suoi = termometri(casa), fuori = fuoriVero(casa)
  const stanze = suoi.filter((x) => !ESTERNO.test(x.nome)).map((x) => ({ id: x.id, nome: x.nome, ...x.stato }))
  const aperte = casa.dispositivi.filter((x) => x.tipo === 'sensore' && x.stato.aperto === true).map((x) => x.nome)
  const avvisi = meteo ? consigli({ prev: meteo, stanze, fuori, aperte, adesso: Date.now() }) : []
  const delta = scarto(letture)
  const allerte = perGiorni(meteo?.allerta, Date.now())
  const esterna = fuori?.temp ?? meteo?.ora.temp
  const Icona = meteo ? CIELO[cielo(meteo.ora.codice).tipo] : CloudSun
  return (
    <Finestra titolo="Meteo" sotto={luogo.luogo} chiudi={chiudi} larga>
      <div className="pila meteo">
        {!meteo ? <p className="vuoto centro">Leggo le previsioni…</p> : <>
          <div className="scheda cielo">
            <Icona aria-hidden />
            <div><b>{g1(fuori?.temp ?? meteo.ora.temp)}</b><span>{cielo(meteo.ora.codice).testo}{fuori ? ' · misurata fuori' : ' · prevista'}</span></div>
            <p>{fuori && `Previsione ${g1(meteo.ora.temp)} · `}Percepita {g1(meteo.ora.percepita)} · Umidità {Math.round(fuori?.um ?? meteo.ora.um)}% · Vento {Math.round(meteo.ora.vento)} km/h</p>
          </div>

          {allerte.map((a) => <div key={a.quando} className={`scheda allerta-dpc l${a.livello}`} role="alert">
            <b>Allerta {COLORI[a.livello]} {a.quando}</b><p>Protezione Civile · {a.zona}{a.rischi.length ? ` · rischio ${a.rischi.join(', ')}` : ''}</p>
          </div>)}
          {!allerte.length && meteo.allerta?.oggi && <p className="vuoto centro">Protezione Civile: nessuna allerta ({meteo.allerta.oggi.zona}).</p>}

          {avvisi.length > 0 && <div className="consigli" role="list">{avvisi.map((a) => <div key={a.id} role="listitem" className={`scheda ${a.urgente ? 'urgente' : ''}`}><b>{a.titolo}</b><p>{a.testo}</p></div>)}</div>}

          <section>
            <div className="sez"><h2>In casa e fuori</h2></div>
            {suoi.length ? <div className="elenco">{suoi.map((x) => (
              <div key={x.id}>
                <span>{x.nome}{x.stato.temp != null && !ESTERNO.test(x.nome) && giudizio(x.stato, esterna)}</span>
                <span className="misure">{x.stato.temp == null ? 'Non risponde' : <>{g1(x.stato.temp)} <Droplets aria-hidden />{Math.round(x.stato.um)}%</>}</span>
              </div>
            ))}</div> : <p className="vuoto">Quando aggiungi i sensori (Impostazioni, Sonoff, Cerca dispositivi) qui vedi le temperature vere. Chiama "Esterno" quello che metti fuori.</p>}
          </section>

          <section>
            <div className="sez"><h2>Prossime ore</h2>{delta != null && delta !== 0 && <span className="vuoto">corrette col tuo sensore ({delta > 0 ? '+' : ''}{g1(delta)})</span>}</div>
            <div className="ore">{meteo.ore.map((o, i) => { const I = CIELO[cielo(o.codice).tipo]; return (
              <div key={o.t}><span>{i ? ora(o.t) : 'Ora'}</span><I aria-label={cielo(o.codice).testo} /><b>{gradi(Math.round(o.temp + (delta ?? 0)))}</b><small>{o.prob >= 20 ? `${o.prob}%` : ''}</small></div>
            ) })}</div>
          </section>

          <section>
            <div className="sez"><h2>Prossimi giorni</h2></div>
            <div className="elenco">{meteo.giorni.map((d, i) => { const I = CIELO[cielo(d.codice).tipo]; return (
              <div key={d.t}><span className="nome-giorno">{giorno(d.t, i)}</span><span className="misure"><I aria-label={cielo(d.codice).testo} />{d.prob >= 20 && <small>{d.prob}%</small>}</span><span className="misure">{gradi(Math.round(d.min))} / <b>{gradi(Math.round(d.max))}</b></span></div>
            ) })}</div>
            <p className="vuoto">Alba {orario(meteo.giorni[0].alba)} · Tramonto {orario(meteo.giorni[0].tramonto)}</p>
          </section>
        </>}

        {suoi.map((x) => <Grafico key={x.id} nome={x.nome} punti={letture.flatMap((l) => (l.sensori?.[x.id]?.temp != null ? [{ t: l.t, a: l.sensori[x.id].temp, b: ESTERNO.test(x.nome) ? l.prev?.temp : null }] : []))} />)}

        <button className="btn" onClick={() => setCambia(true)}>Cambia posizione</button>
        <p className="vuoto centro">Previsioni: <a href="https://open-meteo.com" target="_blank" rel="noreferrer">Open-Meteo.com</a></p>
      </div>
    </Finestra>
  )
}
