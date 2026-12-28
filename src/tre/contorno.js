// Il contorno unico di tanti rettangoli [x0, z0, x1, z1] accostati o sovrapposti:
// serve a fare il basamento in un pezzo solo, che segue i muri senza gradini.
export function contorno(rettangoli) {
  const tondo = (n) => Math.round(n * 1000) / 1000
  const rr = rettangoli.map((r) => r.map(tondo))
  const asse = (i, j) => [...new Set(rr.flatMap((r) => [r[i], r[j]]))].sort((a, b) => a - b)
  const xs = asse(0, 2), zs = asse(1, 3)
  const pieno = (i, j) => {
    if (i < 0 || j < 0 || i >= xs.length - 1 || j >= zs.length - 1) return false
    const x = (xs[i] + xs[i + 1]) / 2, z = (zs[j] + zs[j + 1]) / 2
    return rr.some(([a, b, c, d]) => x > a && x < c && z > b && z < d)
  }
  // i lati di confine, tutti con il pieno dalla stessa parte
  const lati = new Map()
  const lato = (a, b) => { const k = a.join(); lati.set(k, [...(lati.get(k) ?? []), b]) }
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < zs.length - 1; j++) {
    if (!pieno(i, j)) continue
    if (!pieno(i, j - 1)) lato([i, j], [i + 1, j])
    if (!pieno(i + 1, j)) lato([i + 1, j], [i + 1, j + 1])
    if (!pieno(i, j + 1)) lato([i + 1, j + 1], [i, j + 1])
    if (!pieno(i - 1, j)) lato([i, j + 1], [i, j])
  }
  const giri = []
  while (lati.size) {
    let p = lati.keys().next().value.split(',').map(Number)
    const giro = []
    while (lati.has(p.join())) {
      const k = p.join(), vie = lati.get(k)
      giro.push(p); p = vie.pop()
      if (!vie.length) lati.delete(k)
    }
    // restano solo gli angoli
    const n = giro.length
    giri.push(giro.filter((q, i) => { const a = giro[(i + n - 1) % n], b = giro[(i + 1) % n]; return !(a[0] === b[0] || a[1] === b[1]) }).map(([i, j]) => [xs[i], zs[j]]))
  }
  return giri
}
// positivo = bordo esterno, negativo = buco
export const area = (g) => g.reduce((s, [x, z], i) => { const [a, b] = g[(i + 1) % g.length]; return s + x * b - a * z }, 0) / 2
