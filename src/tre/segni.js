// Dove mettere i comandi: accanto all'oggetto, mai sopra. Un filo sottile li lega.
const VERSI = Array.from({ length: 24 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 12; return [Math.cos(a), Math.sin(a), Math.min(i, 24 - i)] })
const LONTANO = [0, 14, 30, 52, 80]
const stringi = (v, a, b) => Math.min(b, Math.max(a, v))
// di quanto un cerchio entra in un rettangolo [x0, y0, x1, y1]
export const entra = (x, y, r, [x0, y0, x1, y1]) => {
  const fuori = Math.hypot(x - stringi(x, x0, x1), y - stringi(y, y0, y1))
  return fuori > 0 ? Math.max(0, r - fuori) : r + Math.min(x - x0, x1 - x, y - y0, y1 - y)
}

/* oggetti: [{ id, r }] da comandare; vietati: rettangoli da non coprire; deboli: meglio di no.
   prima: posto scelto l'ultima volta, che si tiene finche' va bene (i comandi non saltano mentre si gira). */
// un segno con la scritta e' una capsula: `e` e' quanto sporge di lato oltre il cerchio
const capsula = (x, y, r, e, v) => (e ? Math.max(entra(x - e, y, r, v), entra(x, y, r, v), entra(x + e, y, r, v)) : entra(x, y, r, v))
// dal centro al bordo della capsula, nella direzione data
export const bordo = (dx, dy, r, e = 0) => { const d = Math.hypot(dx, dy) || 1; return Math.min((r + e) / Math.max(1e-6, Math.abs(dx / d)), r / Math.max(1e-6, Math.abs(dy / d)), r + e) }

export function disponi(oggetti, { larg, alt, raggio, vietati = [], deboli = [], prima = new Map() }) {
  const scelti = new Map(), aria = 10
  for (let giro = 0; giro < 2; giro++) for (const { id, r, e = 0, lato } of oggetti) {
    const cx = (r[0] + r[2]) / 2, cy = (r[1] + r[3]) / 2, mx = (r[2] - r[0]) / 2 + raggio + e + aria, my = (r[3] - r[1]) / 2 + raggio + aria
    const visto = cx > 0 && cx < larg && cy > 0 && cy < alt, vecchio = prima.get(id)
    let meglio = null
    VERSI.forEach(([dx, dy, giu], i) => {
      const base = Math.min(mx / Math.max(1e-6, Math.abs(dx)), my / Math.max(1e-6, Math.abs(dy)))
      LONTANO.forEach((piu, j) => {
        const k = i * LONTANO.length + j, x = cx + dx * (base + piu), y = cy + dy * (base + piu)
        let costo = piu * 0.8 + giu * 2.2 + base * 0.25 - (k === vecchio?.k ? 26 : 0)
        for (const v of vietati) costo += capsula(x, y, raggio + 3, e, v) * 14
        for (const v of deboli) costo += Math.min(raggio, capsula(x, y, raggio, e, v)) * 1.1
        for (const [altro, s] of scelti) if (altro !== id) costo += Math.max(0, raggio * 2 + 8 - Math.hypot(Math.max(0, Math.abs(x - s.x) - e - s.e), y - s.y)) * 16
        if (lato) costo += (1 - (dx * lato[0] + dy * lato[1])) * 45 // da che parte conviene stare
        if (visto) costo += (Math.max(0, raggio + e + 4 - x) + Math.max(0, x + raggio + e + 4 - larg) + Math.max(0, raggio + 4 - y) + Math.max(0, y + raggio + 4 - alt)) * 30
        if (!meglio || costo < meglio.costo) meglio = { k, x, y, cx, cy, costo, e }
      })
    })
    scelti.set(id, meglio)
  }
  return scelti
}
