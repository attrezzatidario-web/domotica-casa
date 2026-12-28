// Meteo e sensori di temperatura: funzioni pure, usate dall'app e dal server.
export const ESTERNO = /estern|balcon|terraz|fuori|giardin/i
// un termometro e' quello di fuori se sta nel posto "Esterno", o se lo dice il nome
export const eFuori = (x) => x.stanza === 'esterna' || ESTERNO.test(x.nome)

export const urlPrevisioni = ({ lat, lon }) => 'https://api.open-meteo.com/v1/forecast?' + new URLSearchParams({
  latitude: lat, longitude: lon, timezone: 'auto', timeformat: 'unixtime', forecast_days: 6,
  current: 'temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,is_day',
  hourly: 'temperature_2m,relative_humidity_2m,precipitation_probability,precipitation,weather_code',
  daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset',
})

// dalla risposta di Open-Meteo a qualcosa di semplice: le prossime 24 ore e 5 giorni (istanti in ms)
export function previsioni(j, adesso) {
  const h = j?.hourly, d = j?.daily, c = j?.current
  if (!h?.time || !d?.time || !c) return null
  const ore = h.time.map((t, i) => ({ t: t * 1000, temp: h.temperature_2m[i], um: h.relative_humidity_2m[i], prob: h.precipitation_probability?.[i] ?? 0, mm: h.precipitation?.[i] ?? 0, codice: h.weather_code[i] }))
    .filter((o) => o.t > adesso - 3600000).slice(0, 25)
  const giorni = d.time.map((t, i) => ({ t: t * 1000, codice: d.weather_code[i], max: d.temperature_2m_max[i], min: d.temperature_2m_min[i], prob: d.precipitation_probability_max?.[i] ?? 0, alba: d.sunrise[i] * 1000, tramonto: d.sunset[i] * 1000 }))
    .filter((g) => g.t > adesso - 24 * 3600000).slice(0, 5)
  return { ora: { temp: c.temperature_2m, um: c.relative_humidity_2m, percepita: c.apparent_temperature, codice: c.weather_code, vento: c.wind_speed_10m, giorno: c.is_day !== 0 }, ore, giorni }
}

export function cielo(codice) {
  if (codice === 0) return { testo: 'Sereno', tipo: 'sole' }
  if (codice <= 2) return { testo: 'Poco nuvoloso', tipo: 'velato' }
  if (codice === 3) return { testo: 'Coperto', tipo: 'nuvole' }
  if (codice <= 48) return { testo: 'Nebbia', tipo: 'nebbia' }
  if (codice <= 67 || (codice >= 80 && codice <= 82)) return { testo: 'Pioggia', tipo: 'pioggia' }
  if (codice <= 86) return { testo: 'Neve', tipo: 'neve' }
  return { testo: 'Temporale', tipo: 'temporale' }
}

// grammi d'acqua in un metro cubo d'aria: e' questo che dice se aprire la finestra asciuga davvero
export const acqua = (t, um) => (216.7 * (um / 100) * 6.112 * Math.exp((17.62 * t) / (243.12 + t))) / (273.15 + t)
export function rugiada(t, um) {
  const g = Math.log(um / 100) + (17.62 * t) / (243.12 + t)
  return (243.12 * g) / (17.62 - g)
}

// Le pareti verso fuori sono piu' fredde dell'aria: li' l'umidita' sale e nasce la muffa.
// 0.7 e' il valore prudente per un muro poco isolato: e' una stima, non una misura.
const saturazione = (t) => Math.exp((17.62 * t) / (243.12 + t))
export function muro({ temp, um }, fuori, isolamento = 0.7) {
  const t = fuori + isolamento * (temp - fuori)
  return { temp: Math.round(t * 10) / 10, um: Math.min(100, Math.round((um * saturazione(temp)) / saturazione(t))) }
}
export const rischioMuffa = (s, fuori) => s.um >= 70 || (typeof fuori === 'number' && fuori < s.temp && muro(s, fuori).um >= 80)

export function benessere({ temp, um }) {
  if (um >= 70) return { testo: 'Molto umido', livello: 2 }
  if (um > 60) return { testo: 'Umido', livello: 1 }
  if (um < 35) return { testo: 'Aria secca', livello: 1 }
  if (temp >= 28) return { testo: 'Caldo', livello: 1 }
  if (temp < 17) return { testo: 'Freddo', livello: 1 }
  return { testo: 'Ideale', livello: 0 }
}

// la prima ora di pioggia probabile nelle prossime 3
export const pioggiaInArrivo = (prev, adesso) => prev?.ore.find((o) => o.t < adesso + 3 * 3600000 && o.t > adesso - 3600000 && (o.prob >= 60 || o.mm >= 0.2)) ?? null

const ora = (t) => new Date(t).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Rome' })
const gradi = (n) => `${String(Math.round(n * 10) / 10).replace('.', ',')}°`
const misura = (x) => typeof x?.temp === 'number' && typeof x?.um === 'number'

// Dalle misure vere e dalle previsioni, cosa conviene fare adesso.
// stanze: [{id, nome, temp, um}], fuori: {temp, um} letta sul balcone (se manca vale la previsione)
export function consigli({ prev, stanze = [], fuori, aperte = [], adesso }) {
  const lista = [], esterno = misura(fuori) ? fuori : prev?.ora
  const piove = prev && pioggiaInArrivo(prev, adesso)
  if (piove && aperte.length) lista.push({ id: 'pioggia', urgente: true, titolo: 'Sta per piovere', testo: `${piove.t <= adesso ? 'Pioggia adesso' : `Pioggia verso le ${ora(piove.t)}`}: chiudi ${aperte.join(', ')}.` })
  for (const s of stanze.filter(misura)) {
    const piuSecca = esterno && acqua(s.temp, s.um) - acqua(esterno.temp, esterno.um) > 1.5
    const freddo = esterno && esterno.temp < s.temp ? muro(s, esterno.temp) : null
    const muffa = rischioMuffa(s, esterno?.temp)
    if (muffa || s.um > 65) lista.push({ id: `umido-${s.id}`, urgente: muffa, titolo: muffa ? `${s.nome}: rischio muffa` : `${s.nome}: umidità alta`,
      testo: `Umidità ${Math.round(s.um)}%${freddo?.um >= 80 ? `, sui muri freddi circa ${freddo.um}%` : ''}. ${piuSecca && !(piove && piove.t <= adesso) ? 'Fuori l\'aria è più secca: apri 10 minuti.' : 'Aprire non aiuta adesso: usa il clima o il deumidificatore.'}` })
    else if (s.um < 35) lista.push({ id: `secco-${s.id}`, titolo: `${s.nome}: aria secca`, testo: `Umidità ${Math.round(s.um)}%.` })
    if (esterno && s.temp >= 25 && s.temp - esterno.temp >= 2 && !piove) lista.push({ id: `fresco-${s.id}`, titolo: `${s.nome}: fuori è più fresco`, testo: `${gradi(esterno.temp)} fuori, ${gradi(s.temp)} dentro: apri per rinfrescare.` })
  }
  const oggi = prev?.giorni[0]
  if (oggi?.max >= 30) lista.push({ id: 'caldo', titolo: 'Giornata calda', testo: `Fino a ${gradi(oggi.max)}: abbassa le tapparelle nelle ore centrali.` })
  const gelo = prev && prev.ore.slice(0, 18).find((o) => o.temp <= 2)
  if (gelo) lista.push({ id: 'gelo', titolo: 'Freddo in arrivo', testo: `${gradi(gelo.temp)} verso le ${ora(gelo.t)}.` })
  return lista
}

// Il balcone non e' la citta': la differenza tra misure vere e previsione corregge le prossime ore.
// letture: [{t, fuori:{temp}, prev:{temp}}]
export function scarto(letture) {
  const d = letture.flatMap((l) => (typeof l.fuori?.temp === 'number' && typeof l.prev?.temp === 'number' ? [l.fuori.temp - l.prev.temp] : [])).sort((a, b) => a - b)
  if (d.length < 8) return null // meno di due ore di misure: non si corregge
  return Math.round(Math.max(-5, Math.min(5, d[Math.floor(d.length / 2)])) * 10) / 10
}

// quali consigli mandare sul telefono: solo quelli urgenti, di giorno, e senza ripetersi
export function daAvvisare(lista, mandati, adesso, oraLocale) {
  if (oraLocale < 8 || oraLocale >= 22) return []
  return lista.filter((c) => c.urgente && adesso - (mandati[c.id] ?? 0) > (c.id === 'pioggia' ? 3 : c.id.startsWith('allerta') ? 48 : 12) * 3600000)
}
