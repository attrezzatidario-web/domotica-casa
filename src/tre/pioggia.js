// Pioggia sul balcone, su un foglio trasparente sopra il 3D: la casa non va ridisegnata.
import * as THREE from 'three'

// il contorno di una stanza come si vede sullo schermo (pavimento e cima dei muri): li' non piove
function contorno(q) {
  q.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const gira = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const meta = (l) => l.reduce((h, p) => { while (h.length > 1 && gira(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); return h }, []).slice(0, -1)
  return [...meta(q), ...meta([...q].reverse())]
}

export function creaPioggia(velo, camera, pavimenti, dentro = []) {
  const area = pavimenti.map(([x0, z0, x1, z1]) => (x1 - x0) * (z1 - z0)), tutta = area.reduce((a, b) => a + b, 0)
  const ALTO = 1.7, gocce = []
  for (let i = 0; i < 230 && tutta; i++) {
    let q = Math.random() * tutta, k = 0
    while (q > area[k] && k < area.length - 1) q -= area[k++]
    const [x0, z0, x1, z1] = pavimenti[k]
    gocce.push({ x: x0 + Math.random() * (x1 - x0), z: z0 + Math.random() * (z1 - z0), fase: Math.random(), v: 1.1 + Math.random() * 0.5 })
  }
  const fermo = matchMedia('(prefers-reduced-motion: reduce)').matches
  const p = new THREE.Vector3()
  let raf = 0, acceso = false, ultimo = 0
  const punto = (x, y, z, w, h) => { p.set(x, y, z).project(camera); return [((p.x + 1) / 2) * w, ((1 - p.y) / 2) * h] }
  const disegna = (ora) => {
    raf = requestAnimationFrame(disegna)
    if (ora - ultimo < 32 || !velo.clientWidth) return // bastano 30 quadri al secondo
    const dt = Math.min(0.08, (ora - ultimo) / 1000), w = velo.clientWidth, h = velo.clientHeight, r = Math.min(devicePixelRatio, 2)
    ultimo = ora
    if (velo.width !== Math.round(w * r) || velo.height !== Math.round(h * r)) { velo.width = Math.round(w * r); velo.height = Math.round(h * r) }
    const c = velo.getContext('2d')
    c.setTransform(r, 0, 0, r, 0, 0); c.clearRect(0, 0, w, h); c.lineCap = 'round'
    const scie = new Path2D(), cerchi = new Path2D()
    for (const g of gocce) {
      g.fase = (g.fase + dt * g.v) % 1.18
      if (g.fase < 1) {
        const y = ALTO * (1 - g.fase), a = punto(g.x, y + 0.16, g.z, w, h), b = punto(g.x, y, g.z, w, h)
        scie.moveTo(...a); scie.lineTo(...b)
      } else { // l'anello dove la goccia tocca terra
        const [x, y] = punto(g.x, 0.01, g.z, w, h), rx = 1 + (g.fase - 1) * 22
        cerchi.moveTo(x + rx, y); cerchi.ellipse(x, y, rx, rx * 0.45, 0, 0, Math.PI * 2)
      }
    }
    c.lineWidth = 1.3; c.strokeStyle = 'rgba(62, 118, 190, .62)'; c.stroke(scie)
    c.lineWidth = 0.9; c.strokeStyle = 'rgba(62, 118, 190, .4)'; c.stroke(cerchi)
    c.globalCompositeOperation = 'destination-out'
    for (const [x0, z0, x1, z1] of dentro) {
      const q = contorno([0, 1].flatMap((y) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z]) => punto(x, y, z, w, h))))
      c.beginPath(); q.forEach((v) => c.lineTo(...v)); c.fill()
    }
    c.globalCompositeOperation = 'source-over'
  }
  const ferma = () => { cancelAnimationFrame(raf); raf = 0 }
  return {
    accendi(si) {
      acceso = !!si && !fermo && !!velo && gocce.length > 0
      velo?.classList.toggle('cade', acceso)
      if (acceso && !raf) raf = requestAnimationFrame(disegna)
      if (!acceso) { ferma(); velo?.getContext('2d').clearRect(0, 0, velo.width, velo.height) }
    },
    ferma,
  }
}
