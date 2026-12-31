// Modalita' vacanza: con l'allarme inserito, la sera le luci si accendono a turno come se ci fosse qualcuno.
// Funzioni pure: il programma di ogni sera si ricalcola uguale dalla data, senza salvarlo.
const rad = Math.PI / 180

// ora del tramonto (ms), approssimata al paio di minuti
export function tramonto(giorno, lat = 41.9, lon = 12.5) {
  const [a, m, g] = giorno.split('-').map(Number)
  const n = (Date.UTC(a, m - 1, g) - Date.UTC(a, 0, 0)) / 86400000
  const decl = -23.44 * Math.cos(rad * (360 / 365) * (n + 10))
  const h = Math.acos((Math.sin(-0.833 * rad) - Math.sin(lat * rad) * Math.sin(decl * rad)) / (Math.cos(lat * rad) * Math.cos(decl * rad))) / rad
  const b = rad * (360 / 365) * (n - 81)
  const tempo = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b)
  return Date.UTC(a, m - 1, g) + (720 - 4 * lon - tempo + 4 * h) * 60000
}

const giornoRoma = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(t)
// quanti ms Roma e' avanti rispetto a UTC quel giorno
const scartoRoma = (giorno) => {
  const mezzodi = Date.parse(`${giorno}T12:00:00Z`)
  return (Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Rome' }).format(mezzodi)) - 12) * 3600000
}

// numeri "a caso" ma sempre gli stessi per lo stesso giorno
function dado(seme) {
  let x = 2166136261
  for (const c of seme) x = Math.imul(x ^ c.charCodeAt(0), 16777619)
  return () => {
    x = Math.imul(x ^ (x >>> 15), x | 1)
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61)
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}

// la serata: una luce alla volta, 18-55 minuti, dal tramonto fino fra le 22:45 e le 23:30
export function serata(luci, giorno, lat, lon) {
  if (!luci.length) return []
  const caso = dado(`${giorno}|${[...luci].sort().join()}`), turni = []
  let da = tramonto(giorno, lat, lon) + caso() * 20 * 60000
  const fine = Date.parse(`${giorno}T22:45:00Z`) - scartoRoma(giorno) + caso() * 45 * 60000
  let prima = null
  while (da < fine - 5 * 60000) {
    const scelte = luci.length > 1 ? luci.filter((id) => id !== prima) : luci
    const id = scelte[Math.floor(caso() * scelte.length)]
    const a = Math.min(fine, da + (18 + caso() * 37) * 60000)
    turni.push({ id, da, a })
    prima = id
    da = a
  }
  return turni
}

// La TV: un po' la mattina, un po' dopo pranzo e la sera, con orari un po' diversi ogni giorno
export function turniTv(giorno) {
  const caso = dado(`tv|${giorno}`), alle = (ora, spostaMin) => Date.parse(`${giorno}T${ora}:00Z`) - scartoRoma(giorno) + caso() * spostaMin * 60000
  const turno = (ora, sposta, dura, piu) => { const da = alle(ora, sposta); return { da, a: da + (dura + caso() * piu) * 60000 } }
  return [turno('10:00', 45, 45, 35), turno('13:00', 30, 60, 40), { da: alle('19:15', 30), a: alle('22:15', 45) }]
}
export const tvAccesa = (adesso) => turniTv(giornoRoma(adesso)).some((t) => adesso >= t.da && adesso < t.a)

export const accese = (luci, adesso, lat, lon) => serata(luci, giornoRoma(adesso), lat, lon).filter((t) => adesso >= t.da && adesso < t.a).map((t) => t.id)
