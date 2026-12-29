// Quali comandi può ricevere la TV: tutto il resto si scarta. Funzioni pure.
export const TASTI = ['KEY_HOME', 'KEY_SOURCE', 'KEY_UP', 'KEY_DOWN', 'KEY_LEFT', 'KEY_RIGHT', 'KEY_ENTER', 'KEY_RETURN', 'KEY_MUTE', 'KEY_VOLUP', 'KEY_VOLDOWN', 'KEY_CHUP', 'KEY_CHDOWN']
export function comando(c) {
  if (c?.tipo === 'spegni') return { tipo: 'spegni' }
  if (c?.tipo === 'tasto' && TASTI.includes(c.tasto)) return { tipo: 'tasto', tasto: c.tasto }
  if (c?.tipo === 'volume' && Number.isInteger(c.valore) && c.valore >= 0 && c.valore <= 100) return { tipo: 'volume', valore: c.valore }
  return null
}
// quello che racconta la TV, ripulito
export function statoTv(s) {
  return {
    accesa: s?.accesa === true,
    volume: Number.isInteger(s?.volume) && s.volume >= 0 && s.volume <= 100 ? s.volume : null,
    app: typeof s?.app === 'string' && s.app ? s.app.slice(0, 30) : null,
    errore: typeof s?.errore === 'string' && s.errore ? s.errore.slice(0, 200) : null,
  }
}
export const inLinea = (visto, ora = Date.now()) => !!visto && ora - Date.parse(visto) < 45000
