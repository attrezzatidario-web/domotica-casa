import { Minus, Plus } from 'lucide-react'
import { descrivi, gradi } from '../lib/casa.js'
import { Fuori } from './Dispositivo.jsx'

const Cursore = ({ etichetta, valore, min = 0, cambia }) => (
  <label className="dc-cur">
    <span>{etichetta} <b>{valore}%</b></span>
    <input type="range" min={min} max={100} value={valore} style={{ '--p': `${((valore - min) / (100 - min)) * 100}%` }} onChange={(e) => cambia(+e.target.value)} />
  </label>
)

const Scelte = ({ voci, scelta, cambia }) => (
  <div className="dc-scelte">
    {voci.map(([v, nome]) => <button key={nome} aria-pressed={v === scelta} onClick={() => cambia(v)}>{nome}</button>)}
  </div>
)

export default function Regola({ x, comanda, ferma }) {
  const { tipo, stato } = x
  const manda = (patch) => comanda(x.id, patch)
  if (tipo === 'sensore')
    return (
      <div className="dc-pila">
        <span className={`chip ${stato.aperto === false ? 'ok' : ''}`} style={{ justifySelf: 'start' }}>{descrivi(x)}</span>
        {!x.ewelink && <p className="dc-vuoto">Il sensore è al suo posto nella casa. Mostrerà aperta o chiusa quando colleghi Sonoff da Gestisci.</p>}
      </div>
    )
  if (tipo === 'tv')
    return (
      <div className="dc-pila">
        <Fuori x={x} className="btn primary dc-largo">Apri {x.app}</Fuori>
        <p className="dc-vuoto">{x.app === 'SmartThings' ? 'Accensione, volume e canali si comandano da lì.' : 'Scegli SmartThings come app da Gestisci.'}</p>
      </div>
    )
  const acceso = <Scelte voci={tipo === 'clima' ? [[false, 'Spento'], [true, 'Acceso']] : [[false, 'Spenta'], [true, 'Accesa']]} scelta={stato.on} cambia={(on) => manda({ on })} />

  if (tipo === 'luce')
    return <div className="dc-pila">{acceso}{stato.lum != null && <Cursore etichetta="Luminosità" min={1} valore={stato.lum} cambia={(lum) => manda({ lum, on: true })} />}</div>

  if (tipo === 'tapparella')
    return (
      <div className="dc-pila">
        <Scelte voci={[[0, 'Chiusa'], [50, 'Metà'], [100, 'Aperta']]} scelta={stato.pos} cambia={(pos) => manda({ pos })} />
        {x.ewelink && <button className="btn dc-largo" onClick={() => ferma(x)}>Ferma</button>}
        <Cursore etichetta="Apertura" valore={stato.pos} cambia={(pos) => manda({ pos })} />
      </div>
    )

  if (tipo === 'clima') {
    const mezzo = x.hon ? 1 : 0.5 // hOn accetta solo gradi interi
    const passo = (n) => manda({ target: Math.min(30, Math.max(16, stato.target + n)), on: true })
    return (
      <div className="dc-pila">
        <div className="dc-gradi">
          <button disabled={stato.target <= 16} aria-label="Abbassa la temperatura" onClick={() => passo(-mezzo)}><Minus /></button>
          <div aria-live="polite"><b>{gradi(stato.target)}</b>{stato.temp != null && <small>Ora in stanza {gradi(stato.temp)}</small>}</div>
          <button disabled={stato.target >= 30} aria-label="Alza la temperatura" onClick={() => passo(mezzo)}><Plus /></button>
        </div>
        {acceso}
        <Scelte voci={['Caldo', 'Freddo', 'Auto', ...(x.hon ? ['Secco', 'Aria'] : [])].map((m) => [m, m])} scelta={stato.modo} cambia={(modo) => manda(x.hon ? { modo, on: true } : { modo })} />
      </div>
    )
  }
  if (tipo === 'elettrodomestico') return <span className={`chip ${stato.on ? 'blue' : ''}`}>{stato.fase}</span>
  return acceso
}
