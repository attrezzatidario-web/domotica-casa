import { DoorClosed, DoorOpen, Lightbulb, Plug, Blinds, Thermometer, Tv, WashingMachine } from 'lucide-react'
import { attivo, comandabile, descrivi, fuori, inverti } from '../lib/casa.js'

export const ICONE = { luce: Lightbulb, presa: Plug, tapparella: Blinds, clima: Thermometer, elettrodomestico: WashingMachine, sensore: DoorClosed, tv: Tv }
export const icona = (x) => (x.tipo === 'sensore' && attivo(x) ? DoorOpen : ICONE[x.tipo] ?? Plug)

// iPhone, iPad (che si dichiara Mac ma ha il tocco) e Android
const telefono = /iPhone|iPad|Android/i.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
export function Fuori({ x, children, ...altro }) {
  const dove = fuori(x, telefono)
  return dove && <a href={dove} {...(!telefono && { target: '_blank', rel: 'noreferrer' })} {...altro}>{children}</a>
}

export default function Dispositivo({ x, n, stanza, comanda, apri }) {
  const Icona = icona(x)
  const su = attivo(x)
  return (
    <div className={`dc-dis ${su ? 'su' : ''}`} style={{ '--n': n }}>
      <button className="dc-apri" onClick={() => apri(x.id)}>
        <span className="dc-tondo"><Icona className="dc-ico" aria-hidden /></span>
        <span><b>{x.nome}</b><small>{stanza ? `${stanza} · ${descrivi(x)}` : descrivi(x)}</small></span>
      </button>
      <Fuori x={x} className="dc-fuori" aria-label={`Apri ${x.app} per ${x.nome}`}><span>Apri</span></Fuori>
      {comandabile(x) && (
        <button className="dc-int" role="switch" aria-checked={su} aria-label={`${x.nome}${stanza ? `, ${stanza}` : ''}`} onClick={() => comanda(x.id, inverti(x))}><i /></button>
      )}
    </div>
  )
}
