import { DoorClosed, DoorOpen, Lightbulb, Plug, Blinds, Thermometer, WashingMachine } from 'lucide-react'
import { attivo, comandabile, descrivi, inverti } from '../lib/casa.js'

export const ICONE = { luce: Lightbulb, presa: Plug, tapparella: Blinds, clima: Thermometer, elettrodomestico: WashingMachine, sensore: DoorClosed }
export const icona = (x) => (x.tipo === 'sensore' && attivo(x) ? DoorOpen : ICONE[x.tipo])

export default function Dispositivo({ x, n, stanza, comanda, apri }) {
  const Icona = icona(x)
  const su = attivo(x)
  return (
    <div className={`dc-dis ${su ? 'su' : ''}`} style={{ '--n': n }}>
      <button className="dc-apri" onClick={() => apri(x.id)}>
        <span className="dc-tondo"><Icona className="dc-ico" aria-hidden /></span>
        <span><b>{x.nome}</b><small>{stanza ? `${stanza} · ${descrivi(x)}` : descrivi(x)}</small></span>
      </button>
      {comandabile(x) && (
        <button className="dc-int" role="switch" aria-checked={su} aria-label={`${x.nome}${stanza ? `, ${stanza}` : ''}`} onClick={() => comanda(x.id, inverti(x))}><i /></button>
      )}
    </div>
  )
}
