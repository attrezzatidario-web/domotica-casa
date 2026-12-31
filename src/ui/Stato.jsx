import { Blinds, CookingPot, DoorClosed, DoorOpen, Lightbulb, Router, Thermometer, WashingMachine } from 'lucide-react'
import { attivo, descrivi, gradi } from '../lib/casa.js'
import { cielo } from '../../supabase/functions/scene/meteo.js'
import { CIELO } from './Meteo.jsx'
import { CloudSun, TriangleAlert } from 'lucide-react'
import { COLORI, perGiorni } from '../../supabase/functions/scene/allerta.js'

// Le pillole sotto il titolo: cosa succede adesso. Toccandone una si aprono quei dispositivi.
export function pillolaMeteo(meteo, fuori) {
  const temp = fuori?.temp ?? meteo?.ora.temp
  const Icona = meteo ? CIELO[cielo(meteo.ora.codice).tipo] : CloudSun
  const a = perGiorni(meteo?.allerta, Date.now())[0]
  if (a) return { tipo: 'meteo', nome: `Allerta ${COLORI[a.livello]}`, Icona: TriangleAlert, su: false, classe: `allerta l${a.livello}`, testo: a.quando === 'oggi' ? 'Oggi' : 'Domani', voci: [] }
  return { tipo: 'meteo', nome: 'Meteo', Icona, su: false, testo: temp == null ? 'Imposta' : `${gradi(Math.round(temp))} fuori`, voci: [] }
}

export function pillole(dispositivi) {
  const di = (tipo) => dispositivi.filter((x) => x.tipo === tipo)
  const lista = []
  const giu = di('modem').filter(attivo)
  if (giu.length) lista.push({ tipo: 'modem', nome: 'Internet', Icona: Router, su: true, testo: 'Non risulta', voci: giu })
  const cucina = di('bimby').filter(attivo)
  if (cucina.length) lista.push({ tipo: 'bimby', nome: 'Bimby', Icona: CookingPot, su: true, testo: descrivi(cucina[0]), voci: cucina })
  const bucato = di('lavatrice').filter(attivo)
  if (bucato.length) lista.push({ tipo: 'lavatrice', nome: 'Lavasciuga', Icona: WashingMachine, su: true, testo: descrivi(bucato[0]), voci: bucato })
  const luci = di('luce')
  if (luci.length) { const n = luci.filter(attivo).length; lista.push({ tipo: 'luce', nome: 'Luci', Icona: Lightbulb, su: n > 0, testo: n ? `${n} ${n === 1 ? 'accesa' : 'accese'}` : 'Spente', voci: luci }) }
  const climi = di('clima')
  if (climi.length) { const c = climi[0].stato; lista.push({ tipo: 'clima', nome: 'Clima', Icona: Thermometer, su: climi.some(attivo), testo: c.on ? `${c.modo} ${gradi(c.target)}` : c.temp != null ? gradi(c.temp) : 'Spento', voci: climi }) }
  const porte = di('sensore')
  if (porte.length) {
    const aperte = porte.filter(attivo), ignote = porte.filter((x) => x.stato.aperto === null).length
    // "tutto chiuso" solo se rispondono tutti
    lista.push({ tipo: 'sensore', nome: 'Porte e finestre', Icona: aperte.length ? DoorOpen : DoorClosed, su: aperte.length > 0, testo: aperte.length ? `${aperte.length} ${aperte.length === 1 ? 'aperta' : 'aperte'}` : ignote ? `${ignote} senza risposta` : 'Tutto chiuso', voci: porte, chiuso: !aperte.length && !ignote })
  }
  const tende = di('tapparella')
  if (tende.length) { const p = Math.round(tende.reduce((s, x) => s + x.stato.pos, 0) / tende.length); lista.push({ tipo: 'tapparella', nome: 'Tapparelle', Icona: Blinds, su: p > 0, testo: p === 0 ? 'Chiuse' : p === 100 ? 'Aperte' : `${p}%`, voci: tende }) }
  return lista
}

export function Pillole({ lista, apri }) {
  return (
    <div className="pillole">
      {lista.map(({ tipo, nome, Icona, su, testo, chiuso, classe = '' }) => (
        <button key={tipo} className={`pillola vetro t-${tipo} ${su ? 'su' : ''} ${chiuso ? 'chiuso' : ''} ${classe}`} onClick={() => apri(tipo)} aria-label={`${nome}: ${testo}`}>
          <span><Icona className="ico" aria-hidden /></span>
          <span><b>{nome}</b><small key={testo}>{testo}</small></span>
        </button>
      ))}
    </div>
  )
}
