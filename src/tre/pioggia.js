// Pioggia sul balcone: fili sottili e schizzi su un foglio trasparente sopra il 3D (la casa non va ridisegnata),
// piu' il pavimento bagnato dentro la scena, che si disegna una volta sola.
import * as THREE from 'three'
import { trama } from './materiali.js'

const ALTO = 1.9, PASSI = 9, TONI = 5

// Quanto si vede di una goccia lungo la sua caduta, visto dall'occhio (ox, oy, oz): [da, a] in metri, o null.
// Sotto la nascondono parapetto e muri; sopra finirebbe a coprire le stanze, e in casa non piove.
export function visibile(x, z, [ox, oy, oz], ostacoli, stanze, taglio) {
  let da = null, a = null
  for (let i = 0; i <= PASSI; i++) {
    const y = (ALTO * i) / PASSI, dx = ox - x, dy = oy - y, dz = oz - z
    const libero = !ostacoli.some(([x0, z0, x1, z1, h]) => {
      if (y >= h && dy > 0) return false
      let t0 = 0.0001, t1 = 1
      for (const [o, d, m, n] of [[x, dx, x0, x1], [y, dy, -1, h], [z, dz, z0, z1]]) {
        if (Math.abs(d) < 1e-9) { if (o < m || o > n) return false; continue }
        const p = (m - o) / d, q = (n - o) / d
        t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q))
      }
      return t0 < t1
    })
    // oltre la goccia, lo sguardo scavalca il muro tagliato ed entra in una stanza?
    const k = y > taglio && dy > 0 ? (taglio - y) / dy : 0, px = x + dx * k, pz = z + dz * k
    const copre = k < 0 && stanze.some(([x0, z0, x1, z1]) => px > x0 && px < x1 && pz > z0 && pz < z1)
    if (libero && !copre) { da ??= y; a = y } else if (da != null) break
  }
  return a > da ? [da, a] : null
}

// velo d'acqua sulle piastrelle: piu' scuro e lucido, a chiazze morbide
export function bagnato(pavimenti, riflessi) {
  const chiazze = trama(256, 256, (g, L, A) => {
    let s = 17
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647
    g.fillStyle = 'rgb(118,118,118)'; g.fillRect(0, 0, L, A)
    for (let i = 0; i < 34; i++) {
      const x = r() * L, y = r() * A, R = 16 + r() * 44, v = r() < 0.6 ? 255 : 40
      for (const dx of [-L, 0, L]) for (const dy of [-A, 0, A]) { // si ripete senza giunte
        const f = g.createRadialGradient(x + dx, y + dy, R * 0.2, x + dx, y + dy, R)
        f.addColorStop(0, `rgba(${v},${v},${v},.5)`); f.addColorStop(1, `rgba(${v},${v},${v},0)`)
        g.fillStyle = f; g.fillRect(0, 0, L, A)
      }
    }
  }, true)
  const m = new THREE.MeshStandardMaterial({ color: '#5b5550', transparent: true, opacity: 0.44, alphaMap: chiazze, roughness: 0.07, envMap: riflessi, envMapIntensity: 0.9, depthWrite: false })
  const gruppo = new THREE.Group()
  for (const [x0, z0, x1, z1] of pavimenti) {
    const geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, 0.004, (z0 + z1) / 2)
    const p = geo.attributes.position, uv = geo.attributes.uv
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 2.6, p.getZ(i) / 2.6) // le due parti del balcone combaciano
    const o = new THREE.Mesh(geo, m)
    o.renderOrder = 1; gruppo.add(o)
  }
  gruppo.visible = false
  return gruppo
}

export function creaPioggia(velo, camera, pavimenti, stanze, ostacoli) {
  const area = pavimenti.map(([x0, z0, x1, z1]) => (x1 - x0) * (z1 - z0)), tutta = area.reduce((a, b) => a + b, 0), gocce = []
  const nuova = (g) => {
    let q = Math.random() * tutta, k = 0
    while (q > area[k] && k < area.length - 1) q -= area[k++]
    const [x0, z0, x1, z1] = pavimenti[k]
    g.x = x0 + Math.random() * (x1 - x0); g.z = z0 + Math.random() * (z1 - z0)
    g.lungo = 0.2 + Math.random() * 0.22; g.v = 3.3 + Math.random() * 1.3; g.forte = 0.45 + Math.random() * 0.55; g.vede = undefined
    return g
  }
  for (let i = 0; i < Math.min(480, tutta * 26); i++) gocce.push({ ...nuova({}), y: Math.random() * (ALTO + 1.6) - 1.6, onda: 1 })
  const fermo = matchMedia('(prefers-reduced-motion: reduce)').matches
  const p = new THREE.Vector3()
  let raf = 0, acceso = false, ultimo = 0, prima = '', resta = 0, turno = 0
  const disegna = (ora) => {
    raf = requestAnimationFrame(disegna)
    const w = velo.clientWidth, h = velo.clientHeight, r = Math.min(devicePixelRatio, 2)
    if (!w || document.hidden) return
    const dt = Math.min(0.05, (ora - ultimo) / 1000)
    ultimo = ora
    if (velo.width !== Math.round(w * r) || velo.height !== Math.round(h * r)) { velo.width = Math.round(w * r); velo.height = Math.round(h * r) }
    const c = velo.getContext('2d'), occhio = camera.position.toArray(), muri = ostacoli()
    // cio' che copre le gocce si ricalcola solo se la casa si muove, un quarto alla volta per non rallentare il dito
    const vista = occhio.map((v) => v.toFixed(2)).join() + muri.map((m) => m[4].toFixed(2)).join()
    if (vista !== prima) resta = 4
    prima = vista
    const tocca = resta > 0 ? turno++ % 4 : -1
    if (resta) resta--
    const taglio = Math.min(...muri.map((m) => m[4]).filter((v) => v > 0.5), 1)
    c.setTransform(r, 0, 0, r, 0, 0); c.clearRect(0, 0, w, h); c.lineCap = 'round'
    const schermo = (x, y, z) => { p.set(x, y, z).project(camera); return [((p.x + 1) / 2) * w, ((1 - p.y) / 2) * h] }
    const metro = h / (2 * Math.tan((camera.fov * Math.PI) / 360)) // punti per metro, a un metro dall'occhio
    const fili = Array.from({ length: TONI }, () => new Path2D()), onde = Array.from({ length: TONI }, () => new Path2D()), spruzzi = new Path2D()
    let grande = 0
    for (const [i, g] of gocce.entries()) {
      if (g.vede === undefined || i % 4 === tocca) g.vede = visibile(g.x, g.z, occhio, muri, stanze, taglio)
      const cade = g.y > 0
      g.y -= g.v * dt
      if (cade && g.y <= 0) { g.onda = 0; g.ox = g.x; g.oz = g.z; g.giu = g.vede?.[0] === 0 }
      if (g.y < -1.6) { nuova(g); g.y = ALTO + Math.random() * 0.4; continue }
      const lontano = Math.hypot(occhio[0] - g.x, occhio[1] - g.y, occhio[2] - g.z), scala = metro / lontano
      grande = Math.max(grande, scala)
      if (g.y > 0 && g.vede) {
        const [da, a] = g.vede, basso = Math.max(da, g.y), alto = Math.min(a, g.y + g.lungo)
        if (alto > basso) {
          const nasce = Math.min(1, Math.max(0, (a - basso) / 0.55)), t = Math.round(nasce * g.forte * TONI) - 1
          if (t >= 0) {
            const u = schermo(g.x, basso, g.z), v = schermo(g.x + (alto - basso) * 0.05, alto, g.z), k = 0.55
            fili[t].moveTo(...u); fili[t].lineTo(u[0] + (v[0] - u[0]) * k, u[1] + (v[1] - u[1]) * k)
            if (t > 1) { fili[t - 2].moveTo(u[0] + (v[0] - u[0]) * k, u[1] + (v[1] - u[1]) * k); fili[t - 2].lineTo(...v) } // la coda sfuma
          }
        }
      }
      if (g.onda < 1) { // dove tocca: un'onda sottile, coricata come il pavimento, e uno spruzzo
        g.onda += dt / 0.5
        if (!g.giu || g.onda >= 1) continue
        const [x, y] = schermo(g.ox, 0.005, g.oz), R = (0.008 + 0.034 * Math.sqrt(g.onda)) * scala, sch = Math.max(0.25, (occhio[1]) / lontano)
        const t = Math.floor((1 - g.onda) * g.forte * TONI)
        onde[t].moveTo(x + R, y); onde[t].ellipse(x, y, R, R * sch, 0, 0, Math.PI * 2)
        // lo spruzzo: tre puntini che saltano fuori appena la goccia batte
        if (g.onda < 0.4 && g.forte > 0.7) for (const [vx, vy] of [[-1, 1], [0.35, 1.5], [1.1, 0.8]]) {
          const q = g.onda / 0.4, d = Math.min(0.6, 0.0045 * scala) * (1 - q * 0.6), sx = x + vx * q * 0.05 * scala, sy = y - vy * (q - q * q * 0.9) * 0.16 * scala
          spruzzi.moveTo(sx + d, sy); spruzzi.arc(sx, sy, d, 0, Math.PI * 2)
        }
      }
    }
    const fine = Math.min(1.25, Math.max(0.55, grande * 0.011))
    for (let t = 0; t < TONI; t++) {
      c.lineWidth = fine; c.strokeStyle = `rgba(92, 116, 146, ${0.13 * (t + 1)})`; c.stroke(fili[t])
      c.lineWidth = fine * 0.65; c.strokeStyle = `rgba(255, 255, 255, ${0.12 * (t + 1)})`; c.stroke(onde[t])
    }
    c.fillStyle = 'rgba(255, 255, 255, .7)'; c.fill(spruzzi)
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
