// Che luce c'e' fuori adesso: dall'ora, da alba e tramonto veri e dal tempo che fa. Funzione pura.
import { cielo } from '../../supabase/functions/scene/meteo.js'
import { tramonto as calcola } from '../../supabase/functions/scene/vacanza.js'

const ORA = 3600000
const coperto = { nuvole: 'nuvole', nebbia: 'nuvole', pioggia: 'pioggia', temporale: 'pioggia', neve: 'nuvole' }

export function momento(adesso, meteo) {
  let g = meteo?.giorni?.find((x) => new Date(x.alba).toDateString() === new Date(adesso).toDateString())
  if (!g) { // senza previsioni: tramonto calcolato, alba simmetrica al mezzogiorno di Roma
    const t = calcola(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(adesso)), mezzo = Date.UTC(new Date(adesso).getUTCFullYear(), new Date(adesso).getUTCMonth(), new Date(adesso).getUTCDate(), 11, 10)
    g = { tramonto: t, alba: 2 * mezzo - t }
  }
  const { alba, tramonto } = g, tempo = meteo ? coperto[cielo(meteo.ora.codice).tipo] ?? 'sereno' : 'sereno'
  const fase = Math.abs(adesso - alba) < 0.7 * ORA ? 'alba' : adesso > tramonto - ORA && adesso < tramonto + 0.6 * ORA ? 'tramonto' : adesso > alba && adesso < tramonto ? 'giorno' : 'notte'
  // dove sta il sole (o la luna) nel cielo, da sinistra a destra
  const diGiorno = adesso >= alba && adesso <= tramonto
  const q = diGiorno ? (adesso - alba) / (tramonto - alba) : ((adesso > tramonto ? adesso - tramonto : adesso - tramonto + 24 * ORA) / (24 * ORA - (tramonto - alba)))
  return { fase, tempo, x: Math.round(14 + 72 * Math.min(1, Math.max(0, q))), y: Math.round(34 - 24 * Math.sin(Math.PI * Math.min(1, Math.max(0, q)))) }
}
