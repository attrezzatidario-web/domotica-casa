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

// I battiscopa come rettangoli [x0, z0, x1, z1]: seguono il contorno dei muri (senza i vani fino a terra),
// girano gli angoli sporgenti e stanno solo dal lato dove c'e' un pavimento di casa.
export function battiscopa({ muri, locali }, sp = 0.012) {
  const pieni = muri.flatMap((m) => {
    const parti = []
    let q = m.da
    for (const [a, b] of m.aperture.filter((v) => v[2] <= 0.1)) { parti.push([q, a]); q = b }
    parti.push([q, m.a])
    return parti.filter(([a, b]) => b - a > 0.001).map(([a, b]) => (m.asse === 'x' ? [a, m.pos, b, m.pos + m.sp] : [m.pos, a, m.pos + m.sp, b]))
  })
  const pavimenti = Object.values(locali).flatMap((l) => l.pavimenti)
  const inCasa = (x, z) => pavimenti.some(([a, b, c, d]) => x > a && x < c && z > b && z < d)
  const pezzi = []
  for (const giro of contorno(pieni)) giro.forEach(([ax, az], i) => {
    const [bx, bz] = giro[(i + 1) % giro.length], l = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / l, uz = (bz - az) / l
    const nx = uz, nz = -ux // verso fuori dal muro
    const davanti = (s) => inCasa(ax + ux * s + nx * 0.02, az + uz * s + nz * 0.02)
    // si spezza dove cambia il pavimento
    const tagli = [0, l, ...pavimenti.flatMap(([a, b, c, d]) => (ux ? [(a - ax) / ux, (c - ax) / ux] : [(b - az) / uz, (d - az) / uz])).filter((s) => s > 0 && s < l)].sort((a, b) => a - b)
    for (let k = 0; k < tagli.length - 1; k++) {
      let [s0, s1] = [tagli[k], tagli[k + 1]]
      if (s1 - s0 < 0.001 || !davanti((s0 + s1) / 2)) continue
      if (s0 === 0 && davanti(-0.02)) s0 = -sp
      if (s1 === l && davanti(l + 0.02)) s1 = l + sp
      const xs = [ax + ux * s0, ax + ux * s1 + nx * sp, ax + ux * s0 + nx * sp, ax + ux * s1], zs = [az + uz * s0, az + uz * s1 + nz * sp, az + uz * s0 + nz * sp, az + uz * s1]
      pezzi.push([Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)])
    }
  })
  return pezzi
}
