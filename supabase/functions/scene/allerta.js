// Allerta della Protezione Civile (bollettino nazionale, pubblicato su GitHub dal DPC). Funzioni pure.
export const BASE = 'https://raw.githubusercontent.com/pcm-dpc/DPC-Bollettini-Criticita-Idrogeologica-Idraulica/master/files/'
export const COLORI = ['', 'gialla', 'arancione', 'rossa']

export const livello = (testo = '') => (/ROSSA/.test(testo) ? 3 : /ARANCIONE/.test(testo) ? 2 : /GIALLA/.test(testo) ? 1 : 0)

// il nome dell'ultimo bollettino sta nell'indice in fondo allo zip latest_all
export const nomeUltimo = (coda) => coda.match(/(\d{8}_\d{4})_today\.shp/)?.[1] ?? null

const nellAnello = (lon, lat, anello) => {
  let dentro = false
  for (let i = 0, j = anello.length - 1; i < anello.length; j = i++) {
    const [xi, yi] = anello[i], [xj, yj] = anello[j]
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) dentro = !dentro
  }
  return dentro
}
export const dentroZona = ({ lat, lon }, g) => (g?.type === 'MultiPolygon' ? g.coordinates : g?.type === 'Polygon' ? [g.coordinates] : [])
  .some(([esterno, ...buchi]) => nellAnello(lon, lat, esterno) && !buchi.some((b) => nellAnello(lon, lat, b)))

// la zona di allerta che contiene la casa, con il livello e quali rischi
export function leggiZona(geojson, luogo) {
  const p = geojson?.features?.find((f) => dentroZona(luogo, f.geometry))?.properties
  if (!p) return null
  const rischi = ['idrogeologico', 'idraulico', 'temporali'].filter((r) => livello(p[`Per rischio ${r}`]))
  return { zona: p['Nome zona'], livello: livello(p['Rappresentata nella mappa']), rischi }
}

const giornoRoma = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(t).replaceAll('-', '')

// il bollettino di ieri vale ancora: il suo "domani" e' il nostro "oggi"
export function perGiorni(a, adesso) {
  if (!a?.bollettino) return []
  const data = a.bollettino.slice(0, 8), oggi = giornoRoma(adesso), ieri = giornoRoma(adesso - 86400000)
  const voci = data === oggi ? [['oggi', a.oggi], ['domani', a.domani]] : data === ieri ? [['oggi', a.domani]] : []
  return voci.flatMap(([quando, v]) => (v?.livello ? [{ quando, ...v }] : []))
}
