import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Clapperboard, Film, House, Music, Play, PlaySquare, Power, Tv as IconaTv, Undo2, Volume2, VolumeX } from 'lucide-react'
import { smartthings, tv } from '../lib/server.js'
import { Fuori } from './Dispositivo.jsx'

// Nessun logo: solo un'icona generica per capire al volo il tipo di programma, a seconda del nome.
function iconaApp(nome = '') {
  const n = nome.toLowerCase()
  if (n.includes('youtube')) return PlaySquare
  if (n.includes('spotify') || n.includes('music')) return Music
  if (n.includes('netflix') || n.includes('prime') || n.includes('disney') || n.includes('video')) return Clapperboard
  return Film
}
const APP = [['FUNCTIONS_NETFLIX', 'Netflix'], ['FUNCTIONS_YOUTUBE', 'YouTube'], ['FUNCTIONS_AMAZON', 'Prime Video'], ['DISNEY', 'Disney+']]

// Lo stato veloce lo racconta il programma sulla TV; comandi, volume e sorgenti passano da SmartThings.
export default function Tv({ x }) {
  const [s, setS] = useState(null)
  const [st, setSt] = useState(null)
  const [errore, setErrore] = useState('')
  const vivo = useRef(true), coda = useRef(Promise.resolve())

  const leggi = useCallback(async (anche) => {
    const [a, b] = await Promise.allSettled([tv({ azione: 'leggi' }), anche ? smartthings({ azione: 'dispositivi' }) : null])
    if (!vivo.current) return
    if (a.status === 'fulfilled') setS(a.value)
    if (anche && b.status === 'fulfilled') setSt(b.value.dispositivi.find((d) => d.tipo === 'tv') ?? null)
    if (anche) setErrore(b.status === 'rejected' ? b.reason.message : '')
  }, [])
  useEffect(() => {
    vivo.current = true
    leggi(true)
    let giro = 0
    const t = setInterval(() => { if (!document.hidden) leggi(++giro % 5 === 0) }, 5000)
    return () => { vivo.current = false; clearInterval(t) }
  }, [leggi])

  // un comando alla volta, nell'ordine in cui si toccano i tasti
  const manda = (comando, poi = 0) => {
    coda.current = coda.current.then(async () => {
      try { await smartthings({ azione: 'comando', id: st.id, comando }); if (vivo.current) setErrore('') }
      catch (e) { if (vivo.current) setErrore(e.message) }
    })
    if (poi) coda.current.then(() => setTimeout(() => vivo.current && leggi(true), poi))
  }
  // il numero si muove subito; quello vero si rilegge quando si smette di toccare
  const attesa = useRef(0)
  const volume = (k, passo) => {
    setSt((v) => (v?.volume == null ? v : { ...v, volume: Math.min(100, Math.max(0, v.volume + passo)), muto: false }))
    manda({ tasto: k })
    clearTimeout(attesa.current)
    attesa.current = setTimeout(() => vivo.current && leggi(true), 3000)
  }
  const accesa = s?.inLinea ? s.accesa : !!(st?.online && st.accesa)
  const app = accesa ? (s?.inLinea && s.app) || st?.app : null
  const Icona = app ? iconaApp(app) : IconaTv
  const pronta = !!st && accesa
  const tasto = (k, nome, contenuto, classe = 'tondo', poi = 0) => (
    <button className={classe} aria-label={nome} disabled={!pronta} onClick={() => manda({ tasto: k }, poi)}>{contenuto}</button>
  )

  return (
    <div className="pila">
      {!s && !st && !errore ? <p className="vuoto centro">Leggo la TV…</p> : (
        <div className="tv-stato" aria-live="polite">
          <span className={`tv-cerchio ${accesa ? 'su' : ''}`}><Icona className="ico" aria-hidden /></span>
          <p className="grande">{accesa ? 'Accesa' : 'Spenta'}</p>
          {accesa && <p className="vuoto">{[app, st?.muto ? 'muto' : st?.volume != null && `volume ${st.volume}`].filter(Boolean).join(' · ')}</p>}
        </div>
      )}
      {errore && <p className="errore centro" role="alert">{errore}</p>}
      <div className="tv-riga">
        <button className={`tondo ${accesa ? '' : 'invito'}`} aria-label={accesa ? 'Spegni la TV' : 'Accendi la TV'} disabled={!st} onClick={() => manda({ accesa: !accesa }, 4000)}><Power className="ico" /></button>
        {tasto('BACK', 'Indietro', <Undo2 className="ico" />)}
        {tasto('HOME', 'Home', <House className="ico" />)}
        {tasto('PLAY_BACK', 'Riproduci o pausa', <Play className="ico" />)}
      </div>
      <div className="tv-croce">
        {tasto('UP', 'Su', <ChevronUp className="ico" />, 'su')}
        {tasto('LEFT', 'Sinistra', <ChevronLeft className="ico" />, 'sx')}
        {tasto('OK', 'OK', 'OK', 'ok')}
        {tasto('RIGHT', 'Destra', <ChevronRight className="ico" />, 'dx')}
        {tasto('DOWN', 'Giù', <ChevronDown className="ico" />, 'giu')}
      </div>
      <div className="tv-riga">
        <button className="tondo segno" aria-label="Volume giù" disabled={!pronta} onClick={() => volume('VOLDOWN', -1)}>−</button>
        {tasto('MUTE', 'Muto', st?.muto ? <VolumeX className="ico" /> : <Volume2 className="ico" />, 'tondo', 1500)}
        <button className="tondo segno" aria-label="Volume su" disabled={!pronta} onClick={() => volume('VOLUP', 1)}>+</button>
        {tasto('CHDOWN', 'Canale giù', 'CH −')}
        {tasto('CHUP', 'Canale su', 'CH +')}
      </div>
      <div className="tv-scelte">
        {APP.map(([k, nome]) => <button key={k} className="btn" disabled={!pronta} onClick={() => manda({ tasto: k }, 5000)}>{nome}</button>)}
        {st?.sorgenti?.map((f) => <button key={f.id} className="btn" disabled={!pronta} onClick={() => manda({ sorgente: f.id }, 5000)}>{f.name}</button>)}
      </div>
      <Fuori x={x} className="btn">Apri {x.app}</Fuori>
    </div>
  )
}
