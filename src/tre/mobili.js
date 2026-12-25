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
}
