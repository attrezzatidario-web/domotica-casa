import { Minus, Plus } from 'lucide-react'
import { gradi } from '../lib/casa.js'

const Cursore = ({ etichetta, valore, min = 0, cambia }) => (
  <label className="block">
    <span className="mb-2 flex justify-between text-sm text-tenue">
      {etichetta} <span className="text-testo tabular-nums">{valore}%</span>
    </span>
    <input
      type="range" className="cursore" min={min} max={100} step={1} value={valore}
      style={{ '--p': `${((valore - min) / (100 - min)) * 100}%` }}
      onChange={(e) => cambia(+e.target.value)}
    />
  </label>
)

const Scelte = ({ voci, scelta, cambia }) => (
  <div className="flex gap-1 rounded-2xl bg-incavo p-1">
    {voci.map(([v, nome]) => (
      <button key={nome} aria-pressed={v === scelta} onClick={() => cambia(v)}
        className={`h-12 flex-1 rounded-xl font-medium transition-colors ${v === scelta ? 'bg-luce text-su-luce' : ''}`}>
        {nome}
      </button>
    ))}
  </div>
)

export default function Regola({ x, comanda }) {
  const { tipo, stato } = x
  const manda = (patch) => comanda(x.id, patch)
  const acceso = <Scelte voci={[[false, tipo === 'clima' ? 'Spento' : 'Spenta'], [true, tipo === 'clima' ? 'Acceso' : 'Accesa']]} scelta={stato.on} cambia={(on) => manda({ on })} />

  if (tipo === 'luce')
    return <div className="space-y-6">{acceso}<Cursore etichetta="Luminosità" min={1} valore={stato.lum} cambia={(lum) => manda({ lum, on: true })} /></div>

  if (tipo === 'tapparella')
    return (
      <div className="space-y-6">
        <Scelte voci={[[0, 'Chiusa'], [50, 'Metà'], [100, 'Aperta']]} scelta={stato.pos} cambia={(pos) => manda({ pos })} />
        <Cursore etichetta="Apertura" valore={stato.pos} cambia={(pos) => manda({ pos })} />
      </div>
    )

  if (tipo === 'clima') {
    const passo = (n) => manda({ target: Math.min(30, Math.max(16, stato.target + n)), on: true })
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <button className="grid size-16 place-items-center rounded-2xl bg-incavo active:opacity-60 disabled:opacity-30" disabled={stato.target <= 16} aria-label="Abbassa di mezzo grado" onClick={() => passo(-0.5)}><Minus /></button>
          <div className="text-center" aria-live="polite">
            <div className="text-6xl font-medium tracking-tight tabular-nums">{gradi(stato.target)}</div>
            {stato.temp != null && <div className="mt-1 text-sm text-tenue">Ora in stanza {gradi(stato.temp)}</div>}
          </div>
          <button className="grid size-16 place-items-center rounded-2xl bg-incavo active:opacity-60 disabled:opacity-30" disabled={stato.target >= 30} aria-label="Alza di mezzo grado" onClick={() => passo(0.5)}><Plus /></button>
        </div>
        {acceso}
        <Scelte voci={['Caldo', 'Freddo', 'Auto'].map((m) => [m, m])} scelta={stato.modo} cambia={(modo) => manda({ modo })} />
      </div>
    )
  }
  if (tipo === 'elettrodomestico') return <p className="text-lg">{stato.fase}</p>
  return acceso
}
