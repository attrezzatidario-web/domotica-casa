import { useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import { descrivi, gradi } from '../lib/casa.js'
import { Batteria, Fuori } from './Dispositivo.jsx'
import { Segmenti } from './Base.jsx'

// Cursore verticale grande: si vede mentre si trascina, il comando parte quando si lascia.
function Leva({ etichetta, valore, min = 0, cambia, tapparella }) {
  const [mio, setMio] = useState(null)
  const v = mio ?? valore
  const leggi = (e) => { const r = e.currentTarget.getBoundingClientRect(); return Math.round(Math.min(100, Math.max(min, (1 - (e.clientY - r.top) / r.height) * 100))) }
  const tasti = { ArrowUp: 5, ArrowRight: 5, ArrowDown: -5, ArrowLeft: -5 }
  return (
    <div className="leva-box">
      <b>{v}%</b>
      <div className={`leva ${tapparella ? 'telo' : ''}`} role="slider" tabIndex={0} aria-label={etichetta} aria-valuemin={min} aria-valuemax={100} aria-valuenow={v} aria-orientation="vertical"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setMio(leggi(e)) }}
        onPointerMove={(e) => mio != null && setMio(leggi(e))}
        onPointerUp={(e) => { if (mio != null) cambia(leggi(e)); setMio(null) }}
        onPointerCancel={() => setMio(null)}
        onKeyDown={(e) => { if (tasti[e.key]) { e.preventDefault(); cambia(Math.min(100, Math.max(min, valore + tasti[e.key]))) } }}>
        <i style={{ transform: `scaleY(${(tapparella ? 100 - v : v) / 100})` }} />
      </div>
    </div>
  )
}

// Quadrante del clima: la temperatura si sceglie girando il dito lungo l'arco (o con + e -).
function Quadrante({ stato, passo, cambia }) {
  const [mio, setMio] = useState(null)
  const v = mio ?? stato.target
  const leggi = (e) => {
    const r = e.currentTarget.getBoundingClientRect()
    const a = (Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) * 180) / Math.PI
    const t = ((a - 135 + 720) % 360) / 270
    return Math.round((16 + 14 * (t > 1 ? (t > 7 / 6 ? 0 : 1) : t)) / passo) * passo
  }
  return (
    <div className={`quadrante ${stato.on ? stato.modo === 'Freddo' ? 'freddo' : 'caldo' : ''} ${mio != null ? 'muove' : ''}`} role="slider" tabIndex={0} aria-label="Temperatura" aria-valuemin={16} aria-valuemax={30} aria-valuenow={v}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setMio(leggi(e)) }}
      onPointerMove={(e) => mio != null && setMio(leggi(e))}
      onPointerUp={(e) => { if (mio != null) cambia(leggi(e)); setMio(null) }}
      onPointerCancel={() => setMio(null)}
      onKeyDown={(e) => { const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); cambia(Math.min(30, Math.max(16, stato.target + d * passo))) } }}>
      <svg viewBox="0 0 200 200" aria-hidden>
        <circle cx="100" cy="100" r="88" pathLength="100" />
        <circle className="arco" cx="100" cy="100" r="88" pathLength="100" style={{ strokeDashoffset: 100 - ((v - 16) / 14) * 75 }} />
        <g style={{ transform: `rotate(${((v - 16) / 14) * 270}deg)` }}><circle className="pomello" cx="188" cy="100" r="7" /></g>
      </svg>
      <div aria-live="polite"><b>{gradi(v)}</b>{stato.temp != null && <small>Ora {gradi(stato.temp)}</small>}</div>
    </div>
  )
}

export default function Regola(p) {
  return <><Comandi {...p} />{p.x.stato.batteria != null && <p className="riga-batteria"><Batteria x={p.x} /></p>}</>
}

function Comandi({ x, comanda, ferma }) {
  const { tipo, stato } = x
  const manda = (patch) => comanda(x.id, patch)
  if (tipo === 'sensore')
    return (
      <div className="pila">
        <p className={`grande ${stato.aperto ? 'allerta' : ''}`}>{descrivi(x)}</p>
        {!x.ewelink && <p className="vuoto">Mostrerà aperta o chiusa quando colleghi Sonoff dalle impostazioni.</p>}
      </div>
    )
  if (tipo === 'movimento' || tipo === 'sirena')
    return <p className="grande">{descrivi(x)}</p>
  if (tipo === 'tv')
    return (
      <div className="pila">
        <Fuori x={x} className="btn pieno">Apri {x.app}</Fuori>
        <p className="vuoto">{x.app === 'SmartThings' ? 'Accensione, volume e canali si comandano da lì.' : 'Scegli SmartThings come app dalle impostazioni.'}</p>
      </div>
    )
  const acceso = <Segmenti etichetta="Acceso o spento" voci={tipo === 'clima' ? [[false, 'Spento'], [true, 'Acceso']] : [[false, 'Spenta'], [true, 'Accesa']]} scelta={stato.on} cambia={(on) => manda({ on })} />

  if (tipo === 'luce')
    return <div className="pila">{stato.lum != null && <Leva etichetta="Luminosità" min={1} valore={stato.on ? stato.lum : 1} cambia={(lum) => manda({ lum, on: true })} />}{acceso}</div>

  if (tipo === 'tapparella')
    return (
      <div className="pila">
        <Leva tapparella etichetta="Apertura" valore={stato.pos} cambia={(pos) => manda({ pos })} />
        <Segmenti etichetta="Posizione" voci={[[0, 'Chiusa'], [50, 'Metà'], [100, 'Aperta']]} scelta={stato.pos} cambia={(pos) => manda({ pos })} />
        {x.ewelink && <button className="btn" onClick={() => ferma(x)}>Ferma</button>}
      </div>
    )

  if (tipo === 'clima') {
    const mezzo = x.hon ? 1 : 0.5 // hOn accetta solo gradi interi
    const passo = (n) => manda({ target: Math.min(30, Math.max(16, stato.target + n)), on: true })
    return (
      <div className="pila">
        <Quadrante stato={stato} passo={mezzo} cambia={(target) => manda({ target, on: true })} />
        <div className="piumeno">
          <button className="tondo" disabled={stato.target <= 16} aria-label="Abbassa la temperatura" onClick={() => passo(-mezzo)}><Minus className="ico" /></button>
          <button className="tondo" disabled={stato.target >= 30} aria-label="Alza la temperatura" onClick={() => passo(mezzo)}><Plus className="ico" /></button>
        </div>
        {acceso}
        <Segmenti etichetta="Modalità" voci={['Caldo', 'Freddo', 'Auto', ...(x.hon ? ['Secco', 'Aria'] : [])].map((m) => [m, m])} scelta={stato.modo} cambia={(modo) => manda(x.hon ? { modo, on: true } : { modo })} />
      </div>
    )
  }
  if (tipo === 'elettrodomestico') return <p className="grande">{stato.fase}</p>
  return <div className="pila">{acceso}</div>
}
