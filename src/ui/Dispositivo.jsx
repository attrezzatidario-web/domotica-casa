import { BatteryFull, BatteryLow, BatteryMedium, CookingPot, DoorClosed, DoorOpen, Lightbulb, PersonStanding, Plug, Router, Siren, Blinds, Thermometer, ThermometerSun, Tv, WashingMachine, RadioTower, Zap, AudioLines } from 'lucide-react'
import { attivo, chiuso, comandabile, descrivi, fuori, inverti } from '../lib/casa.js'

export const ICONE = { luce: Lightbulb, presa: Plug, tapparella: Blinds, clima: Thermometer, elettrodomestico: WashingMachine, lavatrice: WashingMachine, sensore: DoorClosed, movimento: PersonStanding, sirena: Siren, tv: Tv, modem: Router, bimby: CookingPot, termometro: ThermometerSun, centralina: RadioTower, contatore: Zap, alexa: AudioLines }
export const icona = (x) => (x.tipo === 'sensore' && attivo(x) ? DoorOpen : ICONE[x.tipo] ?? Plug)

// iPhone, iPad (che si dichiara Mac ma ha il tocco) e Android
const telefono = /iPhone|iPad|Android/i.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
export function Fuori({ x, children, ...altro }) {
  const dove = fuori(x, telefono)
  return dove && <a href={dove} {...(!telefono && { target: '_blank', rel: 'noreferrer' })} {...altro}>{children}</a>
}

// Livello di batteria, per tutto cio' che ne ha una. Sotto il 20% si vede in rosso.
export function Batteria({ x }) {
  const n = x.stato.batteria
  if (n == null) return null
  const Icona = n <= 20 ? BatteryLow : n <= 60 ? BatteryMedium : BatteryFull
  return <span className={`batteria ${n <= 20 ? 'scarica' : ''}`} role="img" aria-label={`Batteria ${n}%`}><Icona aria-hidden />{n}%</span>
}

// Tessera: l'icona accende e spegne, il resto apre i comandi.
export default function Dispositivo({ x, comanda, apri }) {
  const Icona = icona(x)
  const su = attivo(x)
  const livello = su && (x.tipo === 'tapparella' ? x.stato.pos : x.tipo === 'luce' ? x.stato.lum : null)
  const tondo = <span className={`cerchio ${livello != null && livello < 100 ? 'livello' : ''}`} style={{ '--l': `${livello}%` }}><Icona className="ico" aria-hidden /></span>
  return (
    <div className={`tessera t-${x.tipo} ${su ? 'su' : ''} ${chiuso(x) ? 'chiuso' : ''}`}>
      <button className="tessera-apri" aria-label={`${x.nome}: ${descrivi(x)}${x.stato.batteria == null ? '' : `, batteria ${x.stato.batteria}%`}. Apri i comandi`} onClick={() => apri(x.id)} />
      {comandabile(x)
        ? <button className="tessera-int" role="switch" aria-checked={su} aria-label={x.nome} onClick={() => comanda(x.id, inverti(x))}>{tondo}</button>
        : <span className="tessera-int">{tondo}</span>}
      <span className="tessera-testo"><b>{x.nome}</b><small>{descrivi(x)}</small><Batteria x={x} /></span>
    </div>
  )
}
