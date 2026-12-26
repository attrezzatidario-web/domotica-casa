import { useEffect, useRef, useState } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, House, LogIn, Power, Undo2, VolumeX } from 'lucide-react'
import { collegaTv, ipDiCasa } from '../lib/tv.js'
import { Fuori } from './Dispositivo.jsx'

const STATI = { collego: 'Mi collego alla TV…', pronta: 'TV collegata', negata: 'La TV ha detto di no', no: 'TV non raggiunta' }

export default function Tv({ x, manda }) {
  const { ip, gettone } = x.stato
  const [stato, setStato] = useState('collego')
  const [giro, setGiro] = useState(0)
  const [cambia, setCambia] = useState(false)
  const filo = useRef(null)
  const chiaveNota = useRef(gettone)
  chiaveNota.current = gettone

  useEffect(() => {
    if (!ip) return
    setStato('collego')
    filo.current = collegaTv(ip, chiaveNota.current, { stato: setStato, chiave: (g) => g !== chiaveNota.current && manda({ gettone: g }) })
    return () => filo.current.chiudi()
  }, [ip, giro]) // eslint-disable-line react-hooks/exhaustive-deps

  const salva = (e) => {
    e.preventDefault()
    const nuovo = new FormData(e.target).get('ip').trim()
    if (ipDiCasa(nuovo)) { manda({ ip: nuovo, gettone: null }); setCambia(false); setGiro(giro + 1) }
  }
  const b = (k, nome, contenuto) => (
    <button className="tondo" aria-label={nome} disabled={stato !== 'pronta'} onClick={() => { if (!filo.current.invia(k)) setStato('no') }}>{contenuto}</button>
  )
  const I = (Icona) => <Icona className="ico" />

  if (!ip || cambia)
    return (
      <form className="pila" onSubmit={salva}>
        <label className="campo"><small>Indirizzo IP della TV (lo trovi nelle impostazioni di rete della TV)</small>
          <input name="ip" required inputMode="decimal" pattern="[0-9.]+" defaultValue={ip} placeholder="192.168.x.x" /></label>
        <button className="btn pieno">Collega</button>
      </form>
    )
  return (
    <div className="pila">
      <p className="vuoto centro" aria-live="polite">{STATI[stato]}</p>
      {(stato === 'no' || stato === 'negata') && <>
        <p className="vuoto">Serve il Wi-Fi di casa e la TV accesa. La prima volta: apri il permesso qui sotto, scegli di continuare, torna qui e tocca Riprova. Poi sulla TV premi "Consenti".</p>
        <a className="btn" href={`https://${ip}:8002/api/v2/`} target="_blank" rel="noreferrer">Apri il permesso della TV</a>
        <button className="btn pieno" onClick={() => setGiro(giro + 1)}>Riprova</button>
      </>}
      <div className="telecomando">
        {b('KEY_POWER', 'Accendi o spegni', I(Power))}{b('KEY_HOME', 'Home', I(House))}{b('KEY_SOURCE', 'Sorgente', I(LogIn))}
        <span />{b('KEY_UP', 'Su', I(ChevronUp))}<span />
        {b('KEY_LEFT', 'Sinistra', I(ChevronLeft))}{b('KEY_ENTER', 'OK', 'OK')}{b('KEY_RIGHT', 'Destra', I(ChevronRight))}
        {b('KEY_RETURN', 'Indietro', I(Undo2))}{b('KEY_DOWN', 'Giù', I(ChevronDown))}{b('KEY_MUTE', 'Muto', I(VolumeX))}
        {b('KEY_VOLDOWN', 'Volume giù', 'Vol −')}<span />{b('KEY_VOLUP', 'Volume su', 'Vol +')}
        {b('KEY_CHDOWN', 'Canale giù', 'CH −')}<span />{b('KEY_CHUP', 'Canale su', 'CH +')}
      </div>
      <Fuori x={x} className="btn">Apri {x.app}</Fuori>
      <button className="btn" onClick={() => setCambia(true)}>Cambia indirizzo</button>
    </div>
  )
}
