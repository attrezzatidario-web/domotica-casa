// Mobili modellati: ognuno restituisce un gruppo appoggiato a terra, rivolto verso +z.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

const tela = (l, h, disegna) => {
  const c = document.createElement('canvas')
  c.width = l; c.height = h
  disegna(c.getContext('2d'))
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}
const asta = (da, a, geo, m) => {
  const p = new THREE.Vector3(...da), q = new THREE.Vector3(...a)
  const o = new THREE.Mesh(geo(p.distanceTo(q)), m)
  o.position.copy(p).add(q).multiplyScalar(0.5)
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.sub(p).normalize())
  return o
}

// scocca unica seduta + schienale: una striscia curva con i bordi arrotondati
function scocca() {
  const profilo = new THREE.CatmullRomCurve3([[0.25, 0.445], [0.12, 0.465], [-0.04, 0.452], [-0.15, 0.462], [-0.21, 0.53], [-0.24, 0.65], [-0.265, 0.78], [-0.285, 0.88]].map(([z, y]) => new THREE.Vector3(0, y, z)))
  const NU = 20, NV = 44, pos = [], uv = [], idx = []
  for (const s of [1, -1]) for (let j = 0; j <= NV; j++) {
    const v = 0.5 - 0.5 * Math.cos((Math.PI * j) / NV), c = profilo.getPointAt(v), t = profilo.getTangentAt(v)
    const n = [t.z, -t.y] // normale nel piano z-y: su per la seduta, avanti per lo schienale
    const largo = (0.225 - 0.045 * Math.max(0, (v - 0.45) / 0.55)) * (1 - Math.abs(2 * v - 1) ** 9) ** 0.4
    for (let i = 0; i <= NU; i++) {
      const u = -Math.cos((Math.PI * i) / NU), bordo = Math.sqrt(Math.max(0, 1 - u ** 6)) * Math.sqrt(Math.max(0, 1 - Math.abs(2 * v - 1) ** 14))
      const d = 0.028 * u * u * Math.sin(Math.PI * v) + s * 0.017 * bordo
      pos.push(u * largo, c.y - n[0] * d, c.z + -n[1] * d)
      uv.push((u + 1) / 2, v)
    }
  }
  const R = NU + 1, L = R * (NV + 1)
  for (const f of [0, 1]) for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
    const a = f * L + j * R + i, b = a + 1, c = a + R, d = c + 1
    if (f) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

const cuciture = () => tela(512, 1024, (g) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 1024)
  for (let i = 0; i < 9000; i++) { g.fillStyle = i % 2 ? 'rgba(0,0,0,.07)' : 'rgba(255,255,255,.5)'; g.fillRect((i * 197) % 512, (i * 331) % 1024, 3, 1) }
  const confine = (x) => 520 - x * 0.92
  const riga = (x0, y0, x1, y1) => {
    for (const [dx, c, l] of [[0, 'rgba(18,26,34,.42)', 4], [4, 'rgba(255,255,255,.5)', 3]]) { g.strokeStyle = c; g.lineWidth = l; g.beginPath(); g.moveTo(x0 + dx, y0 + dx); g.lineTo(x1 + dx, y1 + dx); g.stroke() }
  }
  for (let x = 62; x < 512; x += 62) riga(x, 0, x, confine(x))
  for (let k = 0; k < 14; k++) riga(0, confine(0) + k * 74, 512, confine(512) + k * 74)
})

const venature = () => tela(1024, 1024, (g) => {
  g.fillStyle = '#d0a062'; g.fillRect(0, 0, 1024, 1024)
  for (let i = 0; i < 230; i++) {
    const y = i * 4.5, f = i * 0.37
    g.strokeStyle = `rgba(${i % 3 ? '120,78,34' : '236,196,136'},${0.1 + 0.16 * Math.abs(Math.sin(f * 2.3))})`
    g.lineWidth = 1 + 2 * Math.abs(Math.sin(f))
    g.beginPath()
    for (let x = 0; x <= 1024; x += 32) g.lineTo(x, y + 26 * Math.sin(x / 210 + i * 0.018) + 9 * Math.sin(x / 74 + i * 0.05))
    g.stroke()
  }
})

// scatola smussata appoggiata a quota y, centrata in x e z
const morbida = (g, m, l, h, p, x, y, z, r = 0.03) => {
  const o = new THREE.Mesh(new RoundedBoxGeometry(l, h, p, 4, Math.min(r, l / 2.1, h / 2.1, p / 2.1)), m)
  o.position.set(x, y + h / 2, z)
  g.add(o)
  return o
}
const tinta = (color, roughness = 0.9) => new THREE.MeshStandardMaterial({ color, roughness })

// piumino: una superficie con pieghe leggere che scende sui tre lati liberi
function piumino(l, p, cade) {
  const geo = new THREE.PlaneGeometry(1, 1, 56, 56).rotateX(-Math.PI / 2), q = geo.attributes.position
  const L = l + 2 * cade, P = p + cade
  for (let i = 0; i < q.count; i++) {
    const a = q.getX(i) * L, b = (q.getZ(i) + 0.5) * P
    const fx = Math.max(0, Math.abs(a) - l / 2), fz = Math.max(0, b - p), giu = Math.min(cade, Math.hypot(fx, fz))
    const pieghe = 0.012 * Math.sin(a * 5 + b * 7) + 0.009 * Math.sin(b * 11 - a * 4) + 0.006 * Math.sin(a * 17 + b * 3)
    const svaso = 0.05 * Math.sin((Math.min(1, giu / 0.1) * Math.PI) / 2) + 0.012 * Math.sin((a + b) * 14) * Math.min(1, giu / 0.1)
    q.setXYZ(i, Math.sign(a) * (Math.min(Math.abs(a), l / 2) + (fx ? svaso : 0)), pieghe * (giu ? 0.3 : 1) - giu, Math.min(b, p) + (fz ? svaso : 0))
  }
  geo.computeVertexNormals()
  return geo
}

// piastrelle da parete con una greca sottile e una fascia decorata in alto; modulo largo 0,8 m
const ALTO_PIASTRELLE = 1.86
const piastrelle = () => {
  const t = tela(512, 1190, (g) => {
    const y = (m) => 1190 - m * 640
    g.fillStyle = '#d3ccc3'; g.fillRect(0, 0, 512, 1190)
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${i % 2 ? '150,136,122' : '240,236,230'},.16)`; g.fillRect((i * 173) % 512, (i * 307) % 1190, 60 + (i * 31) % 90, 2) }
    g.fillStyle = '#f0ece6'
    for (let m = 0.25; m < 1.6; m += 0.25) g.fillRect(0, y(m), 512, 3)
    for (const x of [0, 256]) g.fillRect(x, 0, 3, 1190)
    const riga = (m, h, c) => { g.fillStyle = c; g.fillRect(0, y(m), 512, h) }
    riga(1.06, 46, '#8a4a44'); riga(1.052, 4, '#2c3344'); riga(0.998, 4, '#2c3344')
    g.strokeStyle = '#e9ded2'; g.lineWidth = 4
    for (let x = 0; x < 512; x += 32) { g.beginPath(); g.moveTo(x + 2, y(1.01)); g.lineTo(x + 2, y(1.042)); g.lineTo(x + 24, y(1.042)); g.lineTo(x + 24, y(1.02)); g.lineTo(x + 12, y(1.02)); g.stroke() }
    riga(ALTO_PIASTRELLE, 170, '#eae2d6')
    for (const m of [1.855, 1.615]) { riga(m, 8, '#b26a56'); riga(m - 0.018, 4, '#2c3344') }
    g.lineWidth = 5; g.strokeStyle = '#b4705c'
    for (let x = -128; x < 640; x += 128) { g.beginPath(); g.ellipse(x, y(1.728), 92, 50, 0, 0, 7); g.stroke() }
    g.fillStyle = '#2c3344'
    for (let x = 64; x < 512; x += 128) for (let k = 0; k < 4; k++) { g.beginPath(); g.ellipse(x + 11 * Math.cos(k * 1.571), y(1.728) + 11 * Math.sin(k * 1.571), 9, 5, k * 1.571, 0, 7); g.fill() }
  })
  t.wrapS = THREE.RepeatWrapping
  return t
}
const giro = (punti, m, z = 1) => {
  const o = new THREE.Mesh(new THREE.LatheGeometry(punti.map(([r, y]) => new THREE.Vector2(r, y)), 40), m)
  o.scale.z = z
  return o
}
const ceramica = () => tinta('#f7f6f3', 0.25)
const cromo = () => new THREE.MeshStandardMaterial({ color: '#b9bbbb', roughness: 0.25, metalness: 0.6 })
const tubetto = (r) => (l) => new THREE.CylinderGeometry(r, r, l, 14)

export const MOBILI = {
  sedia({ colore = '#75848e', legno = '#b98352' }) {
    const g = new THREE.Group()
    const stoffa = new THREE.MeshStandardMaterial({ color: colore, map: cuciture(), roughness: 0.95 })
    const gamba = new THREE.MeshStandardMaterial({ color: legno, roughness: 0.6 })
    g.add(new THREE.Mesh(scocca(), stoffa))
    const tonda = (l) => new THREE.CylinderGeometry(0.015, 0.009, l, 14), traversa = (l) => new THREE.BoxGeometry(0.018, l, 0.018)
    for (const x of [-1, 1]) {
      g.add(asta([x * 0.21, 0, 0.21], [x * 0.155, 0.445, 0.15], tonda, gamba), asta([x * 0.21, 0, -0.23], [x * 0.155, 0.445, -0.12], tonda, gamba))
      g.add(asta([x * 0.155, 0.43, -0.12], [x * 0.155, 0.43, 0.15], traversa, gamba))
    }
    for (const z of [-0.12, 0.15]) g.add(asta([-0.155, 0.43, z], [0.155, 0.43, z], traversa, gamba))
    return g
  },
  tavolo({ raggio = 0.6, alto = 0.75, legno = '#cf9d5e', base = '#1b1a19' }) {
    const g = new THREE.Group(), sp = 0.045
    const nero = new THREE.MeshStandardMaterial({ color: base, roughness: 0.55 }), bordo = new THREE.MeshStandardMaterial({ color: legno, roughness: 0.6 })
    const piano = new THREE.Mesh(new THREE.CylinderGeometry(raggio, raggio, sp, 72), [bordo, new THREE.MeshStandardMaterial({ map: venature(), roughness: 0.6 }), bordo])
    piano.position.y = alto - sp / 2
    g.add(piano)
    // quattro gambe incrociate: dal piede al lato opposto del piano, scostate quel tanto che le fa sfiorare
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a), k = 0.04
      g.add(asta([c * raggio * 0.8 - s * k, 0.02, s * raggio * 0.8 + c * k], [-c * raggio * 0.4 - s * k, alto - sp - 0.01, -s * raggio * 0.4 + c * k], (l) => new THREE.BoxGeometry(0.045, l, 0.07).rotateY(0), nero))
    }
    return g
  },
  // testiera a riquadri imbottiti verso -z, piedi verso +z
  letto({ largo = 1.8, lungo = 2.12, colore = '#dccdb8', lenzuola = '#f3f1ed', rulli = '#c9beb1' }) {
    const g = new THREE.Group(), stoffa = tinta(colore), bianco = tinta(lenzuola), rullo = tinta(rulli)
    morbida(g, stoffa, largo, 0.32, lungo, 0, 0.04, lungo / 2, 0.04)
    morbida(g, bianco, largo - 0.06, 0.24, lungo - 0.14, 0, 0.32, lungo / 2 + 0.03, 0.07)
    const lt = largo + 0.06, ht = 1.22
    morbida(g, stoffa, lt, ht, 0.06, 0, 0, 0, 0.015)
    for (const x of [-1, 1]) morbida(g, stoffa, 0.045, ht, 0.12, x * (lt / 2 - 0.022), 0, 0.02, 0.012)
    morbida(g, stoffa, lt, 0.045, 0.12, 0, ht - 0.045, 0.02, 0.012)
    const lp = (lt - 0.09) / 3, hp = 0.29
    for (let r = 0; r < 4; r++) for (let c = -1; c < 2; c++) morbida(g, stoffa, lp - 0.005, hp - 0.005, 0.075, c * lp, ht - 0.045 - hp * (r + 1), 0.035, 0.03)
    for (const x of [-1, 1]) {
      const c = morbida(g, bianco, largo / 2 - 0.1, 0.15, 0.46, x * largo * 0.245, 0.56, 0.36, 0.07)
      c.rotation.x = 0.16
      const o = asta([x * largo * 0.245 - 0.26, 0.72, 0.55], [x * largo * 0.245 + 0.26, 0.72, 0.55], (l) => new THREE.CapsuleGeometry(0.075, l - 0.1, 8, 20), rullo)
      g.add(o)
    }
    const m = bianco.clone(); m.side = THREE.DoubleSide
    const d = new THREE.Mesh(piumino(largo + 0.02, lungo - 0.66, 0.36), m)
    d.position.set(0, 0.6, 0.68)
    g.add(d)
    return g
  },
  // ante battenti; maniglie = numero della fessura (da sinistra) su cui sta ogni maniglia
  armadio({ largo = 2.4, alto = 2.3, fondo = 0.6, ante = 5, maniglie = [1, 3, 4], colore = '#e3ded2' }) {
    const g = new THREE.Group(), m = tinta(colore, 0.6), ombra = tinta('#5b554c'), acciaio = new THREE.MeshStandardMaterial({ color: '#c9cac8', roughness: 0.3, metalness: 0.5 })
    morbida(g, m, largo, alto, fondo - 0.03, 0, 0, -0.015, 0.006)
    const la = (largo - 0.04) / ante
    morbida(g, ombra, largo - 0.03, alto - 0.05, 0.012, 0, 0.03, fondo / 2 - 0.028, 0.002)
    for (let i = 0; i < ante; i++) morbida(g, m, la - 0.008, alto - 0.07, 0.022, -largo / 2 + 0.02 + la * (i + 0.5), 0.05, fondo / 2 - 0.012, 0.004)
    for (const i of maniglie) morbida(g, acciaio, 0.018, 1.15, 0.03, -largo / 2 + 0.02 + la * i + 0.02, 0.2, fondo / 2 + 0.012, 0.005)
    return g
  },
  // paralume cilindrico di listelli piegati: entrano sopra e sotto, sul fianco fanno un arco
  lampadario({ raggio = 0.215, alto = 0.21, filo = 0.45, colore = '#f6f4ef' }) {
    const g = new THREE.Group(), N = 30, K = 12, pos = [], idx = [], h = alto / 2, dentro = raggio * 0.55
    const m = tinta(colore, 0.65); m.side = THREE.DoubleSide
    const tratti = [
      (t) => [dentro + (raggio - dentro) * t, h, -0.3 * (1 - t) ** 1.6],
      (t) => [raggio, h - alto * t, -0.3 * Math.sin(Math.PI * t)],
      (t) => [raggio - (raggio - dentro) * t, -h, 0.62 * t],
    ]
    for (let i = 0; i < N; i++) for (const tratto of tratti) {
      const inizio = pos.length / 3
      for (let k = 0; k <= K; k++) {
        const [r, y, d] = tratto(k / K), a = (i / N) * Math.PI * 2 + d, mezzo = 0.0125 / raggio
        for (const e of [-1, 1]) pos.push(Math.cos(a + e * mezzo) * r, y, Math.sin(a + e * mezzo) * r)
        if (k < K) { const b = inizio + k * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2) }
      }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geo.setIndex(idx)
    geo.computeVertexNormals()
    g.add(new THREE.Mesh(geo, m))
    const anello = new THREE.Mesh(new THREE.TorusGeometry(dentro, 0.005, 8, 48).rotateX(Math.PI / 2), m)
    anello.position.y = h
    g.add(anello)
    const tubo = (r) => (l) => new THREE.CylinderGeometry(r, r, l, 16)
    for (let i = 0; i < 3; i++) { const a = (i * Math.PI * 2) / 3; g.add(asta([0, h - 0.01, 0], [Math.cos(a) * dentro, h, Math.sin(a) * dentro], tubo(0.002), m)) }
    g.add(asta([0, h - 0.03, 0], [0, h + 0.045, 0], tubo(0.024), m), asta([0, h, 0], [0, h + filo, 0], tubo(0.004), m))
    g.add(asta([0.05, h, 0.03], [0.05, -h - 0.09, 0.03], tubo(0.0015), m), asta([0.05, -h - 0.125, 0.03], [0.05, -h - 0.085, 0.03], tubo(0.006), m))
    return g
  },
  // lampada da parete: disco opalino con il fermo in ottone
  applique({ raggio = 0.11, ottone = '#b08a4e' }) {
    const g = new THREE.Group()
    const disco = new THREE.Mesh(new THREE.SphereGeometry(raggio, 28, 20), tinta('#fbf7ee', 0.4))
    disco.scale.z = 0.45
    g.add(disco)
    morbida(g, new THREE.MeshStandardMaterial({ color: ottone, roughness: 0.4, metalness: 0.4 }), raggio * 2.1, 0.018, 0.09, 0, -0.009, 0.01, 0.004)
    return g
  },
  // rivestimento di una parete; fori = [da, a, y0, y1] rispetto al centro
  rivestimento({ lungo = 2, fori = [] }) {
    const g = new THREE.Group(), f = new THREE.Shape(), m = lungo / 2, h = ALTO_PIASTRELLE
    f.moveTo(-m, 0); f.lineTo(m, 0); f.lineTo(m, h); f.lineTo(-m, h); f.closePath()
    for (const [a, b, y0, y1] of fori) { const q = new THREE.Path(); q.moveTo(a, Math.max(0.002, y0)); q.lineTo(a, Math.min(y1, h - 0.002)); q.lineTo(b, Math.min(y1, h - 0.002)); q.lineTo(b, Math.max(0.002, y0)); q.closePath(); f.holes.push(q) }
    const geo = new THREE.ShapeGeometry(f), uv = geo.attributes.uv, p = geo.attributes.position
    for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / 0.8, p.getY(i) / h)
    g.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: piastrelle(), roughness: 0.5 })))
    return g
  },
  wc() {
    const g = new THREE.Group(), m = ceramica(), crema = tinta('#f1ecdf', 0.35)
    const vaso = giro([[0.105, 0], [0.11, 0.06], [0.095, 0.2], [0.15, 0.32], [0.185, 0.39], [0.18, 0.405], [0.145, 0.4], [0.11, 0.3], [0, 0.24]], m, 1.32)
    const asse = giro([[0.12, 0.41], [0.195, 0.41], [0.2, 0.42], [0.195, 0.432], [0.12, 0.432], [0.12, 0.41]], crema, 1.32)
    for (const o of [vaso, asse]) { o.position.z = 0.4; g.add(o) }
    morbida(g, m, 0.2, 0.36, 0.14, 0, 0.04, 0.1, 0.04)
    const coperchio = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.195, 0.018, 40).rotateX(Math.PI / 2), crema)
    coperchio.scale.y = 1.25; coperchio.position.set(0, 0.66, 0.1); coperchio.rotation.x = -0.12
    g.add(coperchio)
    return g
  },
  bidet() {
    const g = new THREE.Group(), m = ceramica(), c = cromo()
    const vaso = giro([[0.11, 0], [0.115, 0.06], [0.1, 0.2], [0.15, 0.31], [0.185, 0.385], [0.18, 0.4], [0.155, 0.395], [0.13, 0.33], [0, 0.29]], m, 1.4)
    vaso.position.z = 0.36; g.add(vaso)
    morbida(g, m, 0.22, 0.36, 0.16, 0, 0.04, 0.11, 0.04)
    g.add(asta([0, 0.4, 0.13], [0, 0.48, 0.14], tubetto(0.016), c), asta([0, 0.47, 0.14], [0, 0.455, 0.24], tubetto(0.011), c))
    return g
  },
  lavabo({ largo = 0.62, fondo = 0.46, legno = '#8a6240' }) {
    const g = new THREE.Group(), m = ceramica(), w = tinta(legno, 0.6), c = cromo()
    morbida(g, w, largo - 0.03, 0.46, fondo - 0.02, 0, 0.36, fondo / 2 - 0.01, 0.006)
    morbida(g, tinta('#5e4029'), largo - 0.05, 0.006, fondo - 0.018, 0, 0.58, fondo / 2 - 0.008, 0.002)
    morbida(g, m, largo, 0.035, fondo, 0, 0.82, fondo / 2, 0.012)
    morbida(g, tinta('#dedfdd', 0.25), largo * 0.68, 0.004, fondo * 0.56, 0, 0.8535, fondo * 0.58, 0.002)
    g.add(asta([0, 0.853, fondo * 0.58], [0, 0.861, fondo * 0.58], tubetto(0.026), c))
    g.add(asta([0, 0.85, 0.07], [0, 0.98, 0.07], tubetto(0.02), c), asta([0, 0.945, 0.07], [0, 0.935, 0.19], tubetto(0.013), c))
    return g
  },
  specchio({ largo = 0.8, alto = 0.85, luce = 1 }) {
    const g = new THREE.Group(), c = cromo()
    morbida(g, tinta('#6e6c69', 0.5), largo, alto, 0.02, 0, 0, 0.012, 0.004)
    morbida(g, new THREE.MeshStandardMaterial({ color: '#c3d0d3', roughness: 0.12, metalness: 0.35 }), largo - 0.02, alto - 0.02, 0.004, 0, 0.01, 0.024, 0.001)
    if (luce) { morbida(g, c, 0.32, 0.018, 0.035, 0, alto + 0.05, 0.11, 0.004); morbida(g, c, 0.05, 0.03, 0.1, 0, alto + 0.042, 0.05, 0.004) }
    return g
  },
  // cassetta alta con il tubo che scende al muro
  cassetta() {
    const g = new THREE.Group(), m = ceramica(), c = cromo()
    morbida(g, m, 0.36, 0.36, 0.17, 0, 0, 0.09, 0.06)
    g.add(asta([0, 0, 0.09], [0, -0.12, 0.09], tubetto(0.02), c), asta([0, -0.12, 0.09], [0, -0.17, 0], tubetto(0.02), c))
    return g
  },
  lavatrice({ largo = 0.6, alto = 0.85, fondo = 0.52 }) {
    const g = new THREE.Group(), m = tinta('#f4f4f3', 0.35), grigio = tinta('#cfd1d2', 0.4), f = fondo / 2
    morbida(g, m, largo, alto, fondo, 0, 0, 0, 0.02)
    morbida(g, grigio, largo - 0.03, 0.11, 0.012, 0, alto - 0.14, f, 0.005)
    const oblo = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.028, 14, 44), m); oblo.position.set(0, 0.42, f + 0.008)
    const vetro = new THREE.Mesh(new THREE.SphereGeometry(0.15, 28, 16), tinta('#2a2e33', 0.15)); vetro.scale.z = 0.22; vetro.position.set(0, 0.42, f)
    g.add(oblo, vetro)
    for (const [x, r] of [[0.05, 0.028], [0.15, 0.016], [0.21, 0.016]]) g.add(asta([x, alto - 0.085, f], [x, alto - 0.085, f + 0.03], tubetto(r), m))
    return g
  },
  // box doccia ad angolo: muri dietro (-z) e a destra (+x)
  doccia({ largo = 0.72, fondo = 0.66, alto = 1.88 }) {
    const g = new THREE.Group(), m = ceramica(), telaio = tinta('#efebdd', 0.5), c = cromo(), x = largo / 2, z = fondo / 2, b = 0.12
    const vetro = new THREE.MeshStandardMaterial({ color: '#dfe6e2', transparent: true, opacity: 0.42, roughness: 0.6, depthWrite: false, side: THREE.DoubleSide })
    morbida(g, m, largo, b, fondo, 0, 0, 0, 0.02)
    morbida(g, tinta('#e3e4e2', 0.3), largo - 0.12, 0.004, fondo - 0.12, 0, b - 0.001, 0, 0.002)
    for (const [px, pz] of [[-x, -z], [-x, z], [x, z]]) morbida(g, telaio, 0.03, alto - b, 0.03, px + (px < 0 ? 0.015 : -0.015), b, pz + (pz < 0 ? 0.015 : -0.015), 0.004)
    for (const y of [b, alto - 0.045]) { morbida(g, telaio, largo, 0.045, 0.03, 0, y, z - 0.015, 0.004); morbida(g, telaio, 0.03, 0.045, fondo, -x + 0.015, y, 0, 0.004) }
    const lastra = (l, px, pz, giro) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(l, alto - b - 0.06), vetro); o.position.set(px, (alto + b) / 2, pz); o.rotation.y = giro; g.add(o) }
    lastra(fondo - 0.04, -x + 0.015, 0, Math.PI / 2); lastra(largo * 0.55, -x + largo * 0.29, z - 0.015, 0)
    morbida(g, telaio, 0.022, alto - b - 0.06, 0.022, -x + largo * 0.57, b + 0.03, z - 0.015, 0.003)
    g.add(asta([x - 0.05, 1.0, -z + 0.2], [x - 0.05, 2.0, -z + 0.2], tubetto(0.01), c), asta([x - 0.05, 2.0, -z + 0.2], [x - 0.2, 1.97, -z + 0.2], tubetto(0.01), c), asta([x - 0.2, 1.975, -z + 0.2], [x - 0.2, 1.955, -z + 0.2], tubetto(0.07), c))
    return g
  },
  // tre ripiani in legno su telaio nero
  mensola({ largo = 0.85, alto = 0.95, fondo = 0.2, legno = '#c39a66' }) {
    const g = new THREE.Group(), nero = tinta('#1d1c1b', 0.5), w = tinta(legno, 0.65)
    for (const y of [0.03, 0.34, 0.64]) morbida(g, w, largo, 0.025, fondo - 0.02, 0, y, fondo / 2 - 0.01, 0.004)
    for (const x of [-1, 1]) {
      const px = x * (largo / 2 - 0.1)
      morbida(g, nero, 0.03, alto, 0.025, px, 0, fondo, 0.004)
      for (const y of [0.005, 0.315, 0.615, alto - 0.025]) morbida(g, nero, 0.03, 0.025, fondo, px, y, fondo / 2, 0.004)
    }
    return g
  },
  // robot da cucina da banco: base bassa con schermo inclinato davanti, boccale con manico
  robot({ largo = 0.253, fondo = 0.405, alto = 0.336 }) {
    const g = new THREE.Group(), nero = tinta('#1c1d1f', 0.45), opaco = tinta('#2b2d30', 0.7), c = cromo(), m = fondo / 2, hb = 0.122
    const f = new THREE.Shape([[-m, 0], [m - 0.012, 0], [m, 0.03], [m - 0.1, hb], [-m + 0.02, hb], [-m, hb - 0.03]].map(([z, y]) => new THREE.Vector2(z, y)))
    const corpo = new THREE.Mesh(new THREE.ExtrudeGeometry(f, { depth: largo - 0.016, bevelThickness: 0.008, bevelSize: 0.006, bevelSegments: 3 }).translate(0, 0, -largo / 2 + 0.008).rotateY(-Math.PI / 2), nero)
    g.add(corpo)
    const immagine = tela(256, 160, (t) => {
      t.fillStyle = '#f4f4f1'; t.fillRect(0, 0, 256, 160)
      t.fillStyle = '#4b4f52'; t.fillRect(20, 16, 96, 9)
      ;['#d99a3d', '#7d9a5b', '#c9653f', '#e0bf72'].forEach((k, i) => { t.fillStyle = k; t.fillRect(20 + i * 56, 44, 48, 56); t.fillStyle = '#b9bbb9'; t.fillRect(20 + i * 56, 108, 38, 6) })
    })
    const schermo = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.115), new THREE.MeshBasicMaterial({ map: immagine }))
    schermo.position.set(0, (0.03 + hb) / 2 + 0.006, m - 0.05 + 0.006)
    schermo.rotation.x = -Math.atan2(0.1, hb - 0.03)
    g.add(schermo)
    // boccale svasato, con coste verticali
    const parete = new THREE.CylinderGeometry(0.094, 0.074, 0.17, 96, 1, true), q = parete.attributes.position
    for (let i = 0; i < q.count; i++) { const k = 1 + 0.018 * Math.cos(Math.atan2(q.getZ(i), q.getX(i)) * 32); q.setX(i, q.getX(i) * k); q.setZ(i, q.getZ(i) * k) }
    parete.computeVertexNormals()
    const boccale = new THREE.Mesh(parete, opaco), zb = -0.07
    boccale.position.set(0, hb + 0.085, zb)
    g.add(boccale)
    const coperchio = giro([[0.09, -0.014], [0.099, -0.012], [0.099, 0.006], [0.092, 0.016], [0.045, 0.02], [0.043, 0.042], [0, 0.042]], nero)
    coperchio.position.set(0, alto - 0.042, zb)
    g.add(coperchio)
    g.add(asta([0, hb + 0.02, zb + 0.088], [0, hb + 0.165, zb + 0.125], (l) => new RoundedBoxGeometry(0.026, l, 0.016, 3, 0.006), c))
    g.add(asta([0, hb + 0.165, zb + 0.125], [0, hb + 0.172, zb + 0.09], (l) => new RoundedBoxGeometry(0.034, l + 0.02, 0.022, 3, 0.008), nero), asta([0, hb + 0.02, zb + 0.09], [0, hb + 0.02, zb + 0.07], (l) => new RoundedBoxGeometry(0.03, l + 0.01, 0.018, 3, 0.006), nero))
    return g
  },
}
