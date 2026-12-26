// Quanto e' buio fuori: 0 di giorno, 1 di notte, con il passaggio graduale del tramonto. Formula solare approssimata, Italia.
export function buio(quando = new Date(), lat = 41.9, lon = 12.5) {
  const R = Math.PI / 180, giorno = (quando - Date.UTC(quando.getUTCFullYear(), 0, 0)) / 864e5
  const decl = -23.44 * Math.cos((2 * Math.PI * (giorno + 10)) / 365) * R
  const ora = quando.getUTCHours() + quando.getUTCMinutes() / 60 + lon / 15
  const alto = Math.asin(Math.sin(lat * R) * Math.sin(decl) + Math.cos(lat * R) * Math.cos(decl) * Math.cos((ora - 12) * 15 * R)) / R
  const t = Math.min(1, Math.max(0, (8 - alto) / 14)) // da 8 gradi sopra l'orizzonte a 6 sotto
  return t * t * (3 - 2 * t)
}
