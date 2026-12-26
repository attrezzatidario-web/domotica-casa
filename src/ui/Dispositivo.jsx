import { DoorClosed, DoorOpen, Lightbulb, PersonStanding, Plug, Siren, Blinds, Thermometer, Tv, WashingMachine } from 'lucide-react'
import { attivo, comandabile, descrivi, fuori, inverti } from '../lib/casa.js'

export const ICONE = { luce: Lightbulb, presa: Plug, tapparella: Blinds, clima: Thermometer, elettrodomestico: WashingMachine, sensore: DoorClosed, movimento: PersonStanding, sirena: Siren, tv: Tv }
export const icona = (x) => (x.tipo === 'sensore' && attivo(x) ? DoorOpen : ICONE[x.tipo] ?? Plug)

// iPhone, iPad (che si dichiara Mac ma ha il tocco) e Android
const telefono = /iPhone|iPad|Android/i.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
export function Fuori({ x, children, ...altro }) {
  const dove = fuori(x, telefono)
  return dove && <a href={dove} {...(!telefono && { target: '_blank', rel: 'noreferrer' })} {...altro}>{children}</a>
}

// Tessera: l'icona accende e spegne, il resto apre i comandi.
export default function Dispositivo({ x, comanda, apri }) {
  const Icona = icona(x)
  const su = attivo(x)
  const livello = su && (x.tipo === 'tapparella' ? x.stato.pos : x.tipo === 'luce' ? x.stato.lum : null)
  const tondo = <span className={`cerchio ${livello != null && livello < 100 ? 'livello' : ''}`} style={{ '--l': `${livello}%` }}><Icona className="ico" aria-hidden /></span>
  return (
    <div className={`tessera t-${x.tipo} ${su ? 'su' : ''}`}>
      <button className="tessera-apri" aria-label={`${x.nome}: ${descrivi(x)}. Apri i comandi`} onClick={() => apri(x.id)} />
      {comandabile(x)
        ? <button className="tessera-int" role="switch" aria-checked={su} aria-label={x.nome} onClick={() => comanda(x.id, inverti(x))}>{tondo}</button>
        : <span className="tessera-int">{tondo}</span>}
      <span className="tessera-testo"><b>{x.nome}</b><small>{descrivi(x)}</small></span>
    </div>
  )
}
