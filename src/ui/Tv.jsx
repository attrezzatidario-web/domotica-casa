import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, House, LogIn, Power, Undo2, VolumeX } from 'lucide-react'
import { tv } from '../lib/server.js'
import { Fuori } from './Dispositivo.jsx'

export default function Tv({ x }) {
  const [s, setS] = useState(null)
  const [errore, setErrore] = useState('')
  const vivo = useRef(true)

  const leggi = useCallback(async () => {
    try { const r = await tv({ azione: 'leggi' }); if (vivo.current) { setS(r); setErrore('') } }
    catch (e) { if (vivo.current) setErrore(e.message) }
  }, [])
  useEffect(() => {
    vivo.current = true
    leggi()
    const t = setInterval(() => { if (!document.hidden) leggi() }, 4000)
    return () => { vivo.current = false; clearInterval(t) }
  }, [leggi])

  const manda = async (comando) => {
    try { await tv({ azione: 'comando', comando }); setErrore(''); setTimeout(leggi, 1500) }
    catch (e) { setErrore(e.message) }
  }
  const pronta = !!s?.inLinea && s.accesa
  const b = (k, nome, contenuto) => (
    <button className="tondo" aria-label={nome} disabled={!pronta} onClick={() => manda({ tipo: 'tasto', tasto: k })}>{contenuto}</button>
  )
  const I = (Icona) => <Icona className="ico" />
  const stato = !s ? 'Leggo la TV…' : pronta ? ['Accesa', s.app, s.volume != null && `volume ${s.volume}`].filter(Boolean).join(' · ') : 'Spenta o non collegata'

  return (
    <div className="pila">
      <p className="vuoto centro" aria-live="polite">{errore || stato}</p>
      <div className="telecomando">
        <button className="tondo" aria-label="Spegni" disabled={!pronta} onClick={() => manda({ tipo: 'spegni' })}>{I(Power)}</button>
        {b('KEY_HOME', 'Home', I(House))}{b('KEY_SOURCE', 'Sorgente', I(LogIn))}
        <span />{b('KEY_UP', 'Su', I(ChevronUp))}<span />
        {b('KEY_LEFT', 'Sinistra', I(ChevronLeft))}{b('KEY_ENTER', 'OK', 'OK')}{b('KEY_RIGHT', 'Destra', I(ChevronRight))}
        {b('KEY_RETURN', 'Indietro', I(Undo2))}{b('KEY_DOWN', 'Giù', I(ChevronDown))}{b('KEY_MUTE', 'Muto', I(VolumeX))}
        {b('KEY_VOLDOWN', 'Volume giù', 'Vol −')}<span />{b('KEY_VOLUP', 'Volume su', 'Vol +')}
        {b('KEY_CHDOWN', 'Canale giù', 'CH −')}<span />{b('KEY_CHUP', 'Canale su', 'CH +')}
      </div>
      <Fuori x={x} className="btn">Apri {x.app}</Fuori>
    </div>
  )
}
