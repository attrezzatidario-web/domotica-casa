import { Lightbulb, Plug, Blinds, Thermometer, WashingMachine, SlidersHorizontal } from 'lucide-react'
import { attivo, comandabile, descrivi, inverti } from '../lib/casa.js'

export const ICONE = { luce: Lightbulb, presa: Plug, tapparella: Blinds, clima: Thermometer, elettrodomestico: WashingMachine }

export default function Dispositivo({ x, stanza, comanda, apri }) {
  const Icona = ICONE[x.tipo]
  const su = attivo(x)
  const attiva = comandabile(x)
  return (
    <div className={`relative rounded-2xl transition-colors duration-300 ${su ? 'bg-luce text-su-luce' : 'bg-piano'}`}>
      <button
        className="flex h-full min-h-32 w-full flex-col justify-between gap-4 rounded-2xl p-4 text-left active:opacity-70"
        aria-pressed={attiva ? su : undefined}
        onClick={() => (attiva ? comanda(x.id, inverti(x)) : apri(x.id))}
      >
        <Icona size={24} strokeWidth={1.75} aria-hidden />
        <span className="block w-full">
          <span className="block truncate font-semibold">{x.nome}</span>
          <span className={`block truncate text-sm ${su ? '' : 'text-tenue'}`}>
            {stanza ? `${stanza}, ${descrivi(x).toLowerCase()}` : descrivi(x)}
          </span>
        </span>
      </button>
      <button
        className="absolute top-1 right-1 grid size-11 place-items-center rounded-xl active:opacity-60"
        aria-label={`Regola ${x.nome}`}
        onClick={() => apri(x.id)}
      >
        <SlidersHorizontal size={18} strokeWidth={1.75} />
      </button>
    </div>
  )
}
