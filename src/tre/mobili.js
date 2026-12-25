// Mobili modellati: ognuno restituisce un gruppo appoggiato a terra, rivolto verso +z.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { materiale, trama, una } from './materiali.js'

const tinta = (colore, ruvido = 0.75) => materiale(`${colore}/${ruvido}`)
const propria = (chiave, voci) => una('p:' + chiave, () => new THREE.MeshStandardMaterial(voci()))
const asta = (da, a, geo, m) => {
  const p = new THREE.Vector3(...da), q = new THREE.Vector3(...a)
  const o = new THREE.Mesh(geo(p.distanceTo(q)), m)
  o.position.copy(p).add(q).multiplyScalar(0.5)
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.sub(p).normalize())
  return o
}
const tubetto = (r, r2 = r) => (l) => new THREE.CylinderGeometry(r, r2, l, r < 0.02 ? 10 : 24)
// scatola smussata appoggiata a quota y, centrata in x e z
const morbida = (g, m, l, h, p, x, y, z, r = 0.03) => {
  r = Math.min(r, l / 2.1, h / 2.1, p / 2.1)
  const o = new THREE.Mesh(r < 0.0035 ? new THREE.BoxGeometry(l, h, p) : new RoundedBoxGeometry(l, h, p, r > 0.035 ? 4 : r > 0.012 ? 2 : 1, r), typeof m === 'string' ? materiale(m) : m)
  o.position.set(x, y + h / 2, z)
  g.add(o)
  return o
}
const giro = (punti, m, z = 1, lati = 40) => {
  const o = new THREE.Mesh(new THREE.LatheGeometry(punti.map(([r, y]) => new THREE.Vector2(r, y)), lati), m)
  o.scale.z = z
  return o
}
// blocco imbottito: spigoli tondi e bottoni affondati sulla faccia 'y' (sopra) o 'z' (davanti)
function imbottito(l, h, p, r, faccia, { bottoni = [], fondo = 0.012, piega = 0.005, taglio = false }) {
  const n = (v) => Math.max(6, Math.round(v / 0.017)), g = new THREE.BoxGeometry(l, h, p, n(l), n(h), faccia === 'y' ? n(p) : 6)
  const P = g.attributes.position, N = g.attributes.normal, d = [l / 2 - r, h / 2 - r, p / 2 - r], v = new THREE.Vector3(), q = new THREE.Vector3(), su = faccia === 'y'
  const affondo = (a, b) => { // a lungo, b trasversale
    let s = 0
    for (const [x, y] of bottoni) { const dx = a - x, dy = b - y; s += fondo * Math.exp(-(dx * dx + dy * dy) / 0.0011) + piega * Math.exp(-(dx * dx) / 0.00035) * Math.exp(-(dy * dy) / 0.016) }
    if (taglio) s += 0.007 * Math.exp(-(a * a) / 0.00003)
    return s
  }
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i); const fuori = (su ? N.getY(i) : N.getZ(i)) > 0.9
    q.set(Math.max(-d[0], Math.min(d[0], v.x)), Math.max(-d[1], Math.min(d[1], v.y)), Math.max(-d[2], Math.min(d[2], v.z)))
    v.sub(q).normalize()
    const a = q.x, b = su ? q.z : q.y, k = fuori ? 1 : 0, e = 0.002
    P.setXYZ(i, q.x + v.x * r, q.y + v.y * r - (su ? k * affondo(a, b) : 0), q.z + v.z * r - (su ? 0 : k * affondo(a, b)))
    if (k) { const ga = (affondo(a + e, b) - affondo(a - e, b)) / (2 * e), gb = (affondo(a, b + e) - affondo(a, b - e)) / (2 * e); v.x += ga; if (su) v.z += gb; else v.y += gb; v.normalize() }
    N.setXYZ(i, v.x, v.y, v.z)
  }
  return g
}
// cuscino quadrato: gonfio al centro, sottile ai bordi, lati un poco rientranti
function cuscino(l, p) {
  const n = 22, g = new THREE.PlaneGeometry(2, 2, n, n), P = g.attributes.position, tutti = []
  for (const verso of [1, -1]) {
    const f = g.clone(), Q = f.attributes.position
    for (let i = 0; i < P.count; i++) {
      const u = Math.sin((P.getX(i) * Math.PI) / 2), v = Math.sin((P.getY(i) * Math.PI) / 2), z = (p / 2) * Math.max(0, (1 - u * u) * (1 - v * v)) ** 0.42
      Q.setXYZ(i, verso * u * (l / 2) * (1 - 0.05 * (1 - v * v)), v * (l / 2) * (1 - 0.05 * (1 - u * u)), verso * z)
    }
    f.computeVertexNormals(); tutti.push(f)
  }
  return mergeGeometries(tutti)
}
const ceramica = () => materiale('ceramica')
const cromo = () => materiale('cromo')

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

const cuciture = () => trama(512, 1024, (g) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 1024)
  for (let i = 0; i < 9000; i++) { g.fillStyle = i % 2 ? 'rgba(0,0,0,.07)' : 'rgba(255,255,255,.5)'; g.fillRect((i * 197) % 512, (i * 331) % 1024, 3, 1) }
  const confine = (x) => 520 - x * 0.92
  const riga = (x0, y0, x1, y1) => {
    for (const [dx, c, l] of [[0, 'rgba(18,26,34,.42)', 4], [4, 'rgba(255,255,255,.5)', 3]]) { g.strokeStyle = c; g.lineWidth = l; g.beginPath(); g.moveTo(x0 + dx, y0 + dx); g.lineTo(x1 + dx, y1 + dx); g.stroke() }
  }
  for (let x = 62; x < 512; x += 62) riga(x, 0, x, confine(x))
  for (let k = 0; k < 14; k++) riga(0, confine(0) + k * 74, 512, confine(512) + k * 74)
})

// piumino: una superficie con pieghe leggere che scende sui tre lati liberi
function piumino(l, p, cade) {
  const geo = new THREE.PlaneGeometry(1, 1, 64, 64).rotateX(-Math.PI / 2), q = geo.attributes.position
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
  return una('piastrelle', () => trama(512, 1190, (g) => {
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
  }))
}
export const MOBILI = {
  sedia({ colore = '#75848e', legno = '#b98352' }) {
    const g = new THREE.Group()
    const stoffa = propria('sedia' + colore, () => ({ color: colore, map: cuciture(), roughness: 0.95 }))
    const gamba = materiale('legno:' + legno)
    g.add(new THREE.Mesh(scocca(), stoffa))
    const tonda = (l) => new THREE.CylinderGeometry(0.015, 0.009, l, 14), traversa = (l) => new THREE.BoxGeometry(0.018, l, 0.018)
    for (const x of [-1, 1]) {
      g.add(asta([x * 0.21, 0, 0.21], [x * 0.155, 0.445, 0.15], tonda, gamba), asta([x * 0.21, 0, -0.23], [x * 0.155, 0.445, -0.12], tonda, gamba))
      g.add(asta([x * 0.155, 0.43, -0.12], [x * 0.155, 0.43, 0.15], traversa, gamba))
    }
    for (const z of [-0.12, 0.15]) g.add(asta([-0.155, 0.43, z], [0.155, 0.43, z], traversa, gamba))
    return g
  },
  tavolo({ raggio = 0.6, alto = 0.75, legno = '#d3a566' }) {
    const g = new THREE.Group(), sp = 0.042, w = materiale('legno:' + legno), y = alto - sp
    g.add(giro([[0, 0], [raggio - 0.006, 0], [raggio, 0.006], [raggio, sp - 0.006], [raggio - 0.006, sp]].map(([r, h]) => [r, y + h]), w, 1, 96))
    const geo = new THREE.CircleGeometry(raggio - 0.006, 96).rotateX(-Math.PI / 2), top = new THREE.Mesh(geo, w); top.position.y = alto; g.add(top)
    // quattro gambe incrociate: dal piede al lato opposto del piano
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a), k = 0.04
      g.add(asta([c * raggio * 0.8 - s * k, 0.012, s * raggio * 0.8 + c * k], [-c * raggio * 0.4 - s * k, y - 0.01, -s * raggio * 0.4 + c * k], (l) => new RoundedBoxGeometry(0.045, l, 0.07, 1, 0.004), materiale('ferro')))
      g.add(asta([c * raggio * 0.8 - s * k, 0, s * raggio * 0.8 + c * k], [c * raggio * 0.8 - s * k, 0.012, s * raggio * 0.8 + c * k], tubetto(0.022), materiale('ferro')))
    }
    return g
  },
  // testiera a riquadri imbottiti verso -z, piedi verso +z
  letto({ largo = 1.8, lungo = 2.12, colore = '#dccdb8', lenzuola = '#f3f1ed', rulli = '#c9beb1' }) {
    const g = new THREE.Group(), stoffa = materiale('velluto:' + colore), bianco = tinta(lenzuola, 0.95), rullo = materiale('tessuto:' + rulli)
    morbida(g, stoffa, largo, 0.32, lungo, 0, 0.04, lungo / 2, 0.04)
    morbida(g, bianco, largo - 0.06, 0.24, lungo - 0.14, 0, 0.32, lungo / 2 + 0.03, 0.07)
    const lt = largo + 0.06, ht = 1.22
    morbida(g, stoffa, lt, ht, 0.06, 0, 0, 0, 0.015)
    for (const x of [-1, 1]) morbida(g, stoffa, 0.05, ht, 0.12, x * (lt / 2 - 0.025), 0, 0.02, 0.022)
    morbida(g, stoffa, lt, 0.05, 0.12, 0, ht - 0.05, 0.02, 0.022)
    const lp = (lt - 0.09) / 3, hp = 0.29
    for (let r = 0; r < 4; r++) for (let c = -1; c < 2; c++) morbida(g, stoffa, lp - 0.005, hp - 0.005, 0.075, c * lp, ht - 0.045 - hp * (r + 1), 0.035, 0.03)
    for (const x of [-1, 1]) {
      const c = morbida(g, bianco, largo / 2 - 0.1, 0.15, 0.46, x * largo * 0.245, 0.56, 0.36, 0.07)
      c.rotation.x = 0.16
      const o = asta([x * largo * 0.245 - 0.26, 0.72, 0.55], [x * largo * 0.245 + 0.26, 0.72, 0.55], (l) => new THREE.CapsuleGeometry(0.075, l - 0.1, 8, 20), rullo)
      g.add(o)
    }
    const m = propria('piumino' + lenzuola, () => ({ color: lenzuola, roughness: 0.95, side: THREE.DoubleSide }))
    const d = new THREE.Mesh(piumino(largo + 0.02, lungo - 0.66, 0.36), m)
    d.position.set(0, 0.6, 0.68)
    g.add(d)
    return g
  },
  // ante battenti; maniglie = numero della fessura (da sinistra) su cui sta ogni maniglia
  armadio({ largo = 2.4, alto = 2.3, fondo = 0.6, ante = 5, maniglie = [1, 3, 4], colore = '#e3ded2' }) {
    const g = new THREE.Group(), m = materiale('laccato:' + colore), ombra = tinta('#5b554c'), acciaio = materiale('inox')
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
    const m = propria('paralume' + colore, () => ({ color: colore, roughness: 0.65, side: THREE.DoubleSide }))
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
  // applique: attacco a muro e fascia in ottone; la lastra satinata, che si accende, la disegna la scena
  applique({ largo = 0.112 }) {
    const g = new THREE.Group(), o = materiale('ottone')
    morbida(g, o, 0.075, 0.075, 0.012, 0, -0.0375, 0.006, 0.003)
    morbida(g, o, 0.05, 0.036, 0.03, 0, -0.018, 0.026, 0.003)
    morbida(g, o, largo + 0.003, 0.044, 0.0125, 0, -0.032, 0.045, 0.0015)
    return g
  },
  // rivestimento di una parete; fori = [da, a, y0, y1] rispetto al centro
  rivestimento({ lungo = 2, fori = [] }) {
    const g = new THREE.Group(), f = new THREE.Shape(), m = lungo / 2, h = ALTO_PIASTRELLE
    f.moveTo(-m, 0); f.lineTo(m, 0); f.lineTo(m, h); f.lineTo(-m, h); f.closePath()
    for (const [a, b, y0, y1] of fori) { const q = new THREE.Path(); q.moveTo(a, Math.max(0.002, y0)); q.lineTo(a, Math.min(y1, h - 0.002)); q.lineTo(b, Math.min(y1, h - 0.002)); q.lineTo(b, Math.max(0.002, y0)); q.closePath(); f.holes.push(q) }
    const geo = new THREE.ShapeGeometry(f), uv = geo.attributes.uv, p = geo.attributes.position
    for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / 0.8, p.getY(i) / h)
    g.add(new THREE.Mesh(geo, propria('piastrelle', () => ({ map: piastrelle(), roughness: 0.28 }))))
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
    const g = new THREE.Group(), m = ceramica(), w = materiale('legno:' + legno), c = cromo()
    morbida(g, w, largo - 0.03, 0.46, fondo - 0.02, 0, 0.36, fondo / 2 - 0.01, 0.006)
    morbida(g, tinta('#5e4029'), largo - 0.05, 0.006, fondo - 0.018, 0, 0.58, fondo / 2 - 0.008, 0.002)
    morbida(g, m, largo, 0.035, fondo, 0, 0.82, fondo / 2, 0.012)
    morbida(g, tinta('#dedfdd', 0.25), largo * 0.68, 0.004, fondo * 0.56, 0, 0.8535, fondo * 0.58, 0.002)
    g.add(asta([0, 0.853, fondo * 0.58], [0, 0.861, fondo * 0.58], tubetto(0.026), c))
    g.add(asta([0, 0.85, 0.07], [0, 0.98, 0.07], tubetto(0.02), c), asta([0, 0.945, 0.07], [0, 0.935, 0.19], tubetto(0.013), c))
    return g
  },
  specchio({ largo = 0.8, alto = 0.85, luce = 1, cornice = '#6e6c69/0.5', bordo = 0.01 }) {
    const g = new THREE.Group(), c = cromo()
    morbida(g, cornice, largo, alto, 0.024, 0, 0, 0.012, 0.004)
    morbida(g, materiale('specchio'), largo - 2 * bordo, alto - 2 * bordo, 0.003, 0, bordo, 0.0245, 0.001)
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
    const vetro = materiale('satinato')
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
    const g = new THREE.Group(), nero = tinta('#1d1c1b', 0.5), w = materiale('legno:' + legno)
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
    const immagine = () => trama(256, 160, (t) => {
      t.fillStyle = '#f4f4f1'; t.fillRect(0, 0, 256, 160)
      t.fillStyle = '#4b4f52'; t.fillRect(20, 16, 96, 9)
      ;['#d99a3d', '#7d9a5b', '#c9653f', '#e0bf72'].forEach((k, i) => { t.fillStyle = k; t.fillRect(20 + i * 56, 44, 48, 56); t.fillStyle = '#b9bbb9'; t.fillRect(20 + i * 56, 108, 38, 6) })
    })
    const schermo = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.115), una('p:ricette', () => new THREE.MeshBasicMaterial({ map: immagine() })))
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
  // divano letto: braccioli bassi e sottili, schienale in due pezzi inclinato, bottoni affondati, piedi a forcina
  divano({ largo = 1.98, fondo = 0.83, colore = '#dccfbd', cuscini = '#9aab97' }) {
    const g = new THREE.Group(), t = materiale('velluto:' + colore), o = materiale('ottone'), b = 0.085, li = largo - 2 * b, zf = fondo / 2
    const seduta = imbottito(li - 0.004, 0.23, 0.6, 0.032, 'y', { bottoni: [-0.36, -0.13, 0.13, 0.36].map((k) => [k * li, 0]), fondo: 0.011, piega: 0.0045, taglio: true })
    const c = new THREE.Mesh(seduta, t); c.position.set(0, 0.345, zf - 0.312); g.add(c)
    morbida(g, 'scuro', li - 0.1, 0.03, 0.5, 0, 0.205, zf - 0.33, 0.008)
    for (const x of [-1, 1]) {
      const meta = li / 2 - 0.003, s = new THREE.Mesh(imbottito(meta, 0.42, 0.125, 0.034, 'z', { bottoni: [-0.24, 0.24].map((k) => [k * meta, 0.045]), fondo: 0.016, piega: 0.007 }), t)
      s.position.set((x * li) / 4, 0.563, zf - 0.677); s.rotation.x = -0.36; g.add(s)
      // bracciolo: pannello sagomato, piu' tondo in alto davanti
      const p = 0.68, h = 0.37, r = 0.014, w = new THREE.Shape(), R = 0.06, q = 0.035, a = r, z1 = p - r, y1 = h - r
      w.moveTo(a + 0.012, a); w.lineTo(z1 - 0.012, a); w.quadraticCurveTo(z1, a, z1, a + 0.012); w.lineTo(z1, y1 - R); w.quadraticCurveTo(z1, y1, z1 - R, y1); w.lineTo(a + q, y1); w.quadraticCurveTo(a, y1, a, y1 - q); w.lineTo(a, a + 0.012); w.quadraticCurveTo(a, a, a + 0.012, a)
      const e = new THREE.ExtrudeGeometry(w, { depth: b - 2 * r, bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: 4, curveSegments: 10 })
      e.translate(0, 0, r - b / 2); e.rotateY(-Math.PI / 2)
      const m = new THREE.Mesh(e, t); m.position.set(x * (largo / 2 - b / 2), 0.2, zf - p); g.add(m)
      for (const [z, v] of [[zf - 0.075, 1], [zf - 0.6, -1]]) { // forcina: due tondini che si chiudono a terra
        const X = x * (largo / 2 - 0.115), pie = [X + x * 0.022, 0.006, z + v * 0.02]
        for (const k of [-1, 1]) g.add(asta([X + k * 0.042, 0.212, z], [pie[0] + k * 0.009, 0.007, pie[2]], tubetto(0.0052), o))
        g.add(asta([pie[0] - 0.0115, 0.0065, pie[2]], [pie[0] + 0.0115, 0.0065, pie[2]], tubetto(0.0058), o))
      }
      // cuscini salvia appoggiati ai braccioli, come nelle foto
      if (cuscini) { const u = new THREE.Mesh(cuscino(0.4, 0.15), materiale('tessuto:' + cuscini)); u.position.set(x * (li / 2 - 0.115), 0.635, zf - 0.33); u.rotation.set(0, (x * -Math.PI) / 2 + x * 0.12, 0); u.rotateX(-0.24); g.add(u) }
    }
    g.add(asta([0, 0.21, zf - 0.3], [0, 0, zf - 0.3], tubetto(0.014, 0.022), materiale('scuro')))
    return g
  },
  tappeto({ largo = 2, fondo = 1.1, colore = '#e6dece' }) {
    const g = new THREE.Group()
    morbida(g, 'pelo:' + colore, largo, 0.024, fondo, 0, 0, 0, 0.011)
    return g
  },
  // gambo e bracci della lampada a due sfere; bracci = [altezza, dx, dz] fino al centro di ogni sfera
  // asta sottile su base tonda; ogni globo (raggio 6,75 cm, lo disegna la scena) poggia in una coppetta di ottone
  piantana({ alto = 1.62, bracci = [], globo = 0.0675 }) {
    const g = new THREE.Group(), o = materiale('ottone'), r = globo + 0.0022
    g.add(giro([[0, 0], [0.122, 0], [0.125, 0.003], [0.125, 0.013], [0.122, 0.016], [0.016, 0.0175], [0.0125, 0.021], [0.0125, 0.04], [0.0085, 0.043]], o, 1, 64))
    g.add(asta([0, 0.02, 0], [0, alto - 0.002, 0], tubetto(0.0085), o), asta([0, alto - 0.002, 0], [0, alto, 0], tubetto(0.007, 0.0085), o))
    for (const [y, x, z] of bracci) {
      const n = Math.hypot(x, z), ux = x / n, uz = z / n
      const arco = Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * 0.86; return [Math.sin(a) * r, n - Math.cos(a) * r] })
      const orlo = arco.at(-1), coppa = giro([[0, arco[0][1] - 0.003], ...arco.slice(1).map(([p, q]) => [p + 0.0018, q - 0.0022]), [orlo[0] + 0.002, orlo[1] + 0.0012], orlo, ...arco.slice(0, -1).reverse()], o, 1, 48)
      coppa.position.y = y
      coppa.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(ux, 0, uz))
      g.add(coppa, asta([0, y, 0], [ux * (n - r + 0.001), y, uz * (n - r + 0.001)], tubetto(0.0075), o))
      g.add(asta([0, y - 0.013, 0], [0, y + 0.013, 0], tubetto(0.0105), o))
    }
    return g
  },
  tv({ largo = 1.24, alto = 0.71 }) {
    const g = new THREE.Group()
    morbida(g, 'ferro', largo * 0.5, alto * 0.5, 0.04, 0, alto * 0.25, 0.02, 0.01); morbida(g, 'ferro', largo, alto, 0.026, 0, 0, 0.05, 0.006)
    morbida(g, 'schermo', largo - 0.018, alto - 0.026, 0.003, 0, 0.018, 0.0638, 0.001); morbida(g, 'cromo', 0.05, 0.004, 0.002, 0, 0.006, 0.064, 0.001)
    return g
  },
  doghe({ largo = 1.92, alto = 2.57, colore = '#cfa977' }) {
    const g = new THREE.Group(), n = Math.round(largo / 0.06), p = largo / n
    morbida(g, '#1a1817/0.95', largo, alto, 0.01, 0, 0, 0.005, 0)
    for (let i = 0; i < n; i++) morbida(g, 'legno:' + colore, p * 0.64, alto - 0.006, 0.024, -largo / 2 + p * (i + 0.5), 0.003, 0.022, 0.003)
    return g
  },
  termosifone({ elementi = 7, alto = 0.62 }) {
    const g = new THREE.Group(), m = materiale('laccato:#f4f1ea'), p = 0.078, l = elementi * p
    for (let i = 0; i < elementi; i++) { const x = -l / 2 + p * (i + 0.5); morbida(g, m, p - 0.008, alto, 0.026, x, 0.13, 0.1, 0.011); morbida(g, m, 0.022, alto - 0.05, 0.07, x, 0.155, 0.065, 0.009) }
    for (const y of [0.18, 0.13 + alto - 0.05]) g.add(asta([-l / 2, y, 0.07], [l / 2, y, 0.07], tubetto(0.02), m))
    g.add(asta([-l / 2 - 0.03, 0, 0.07], [-l / 2 - 0.03, 0.18, 0.07], tubetto(0.008), cromo()), asta([-l / 2 - 0.03, 0.18, 0.07], [-l / 2, 0.18, 0.07], tubetto(0.013), cromo()))
    return g
  },
  frigo({ largo = 0.6, alto = 1.88, fondo = 0.64 }) {
    const g = new THREE.Group(), f = fondo / 2, taglio = alto * 0.355
    morbida(g, '#8e8e8a/0.5', largo, alto, fondo - 0.06, 0, 0, -0.03, 0.008)
    morbida(g, 'inox', largo - 0.004, taglio - 0.04, 0.058, 0, 0.03, f - 0.03, 0.01); morbida(g, 'inox', largo - 0.004, alto - taglio - 0.02, 0.058, 0, taglio + 0.012, f - 0.03, 0.01)
    morbida(g, 'ferro', 0.13, 0.014, 0.01, 0, taglio - 0.022, f - 0.003, 0.003)
    return g
  },
  // basi, piano, forno, induzione e lavello; da sinistra: mobile, forno, lavello
  cucina({ largo = 1.98, fondo = 0.6, colore = '#d3cbc0', piano = '#c29560' }) {
    const g = new THREE.Group(), f = fondo / 2, m = 'laccato:' + colore, y0 = 0.1, y1 = 0.87, a = -largo / 2, x1 = a + 0.57, x2 = x1 + 0.6, x3 = largo / 2
    morbida(g, 'laccato:#a39a8d', largo, y0, fondo - 0.1, 0, 0, -0.03, 0.002); morbida(g, '#8f877c/0.8', largo, y1 - y0, fondo - 0.05, 0, y0, -0.025, 0.002)
    const anta = (da, al, b, h) => { morbida(g, m, al - da - 0.005, h, 0.021, (da + al) / 2, b, f - 0.011, 0.003); morbida(g, 'inox', al - da - 0.005, 0.012, 0.022, (da + al) / 2, b + h + 0.003, f - 0.018, 0.002) }
    anta(a, x1, y0 + 0.004, 0.53); anta(a, x1, 0.655, 0.18)
    anta(x2, (x2 + x3) / 2, y0 + 0.004, 0.731); anta((x2 + x3) / 2, x3, y0 + 0.004, 0.731)
    const xf = (x1 + x2) / 2 // forno
    morbida(g, 'inox', 0.592, 0.115, 0.024, xf, 0.745, f - 0.011, 0.003); morbida(g, 'vetronero', 0.592, 0.53, 0.026, xf, 0.205, f - 0.011, 0.004); morbida(g, m, 0.592, 0.094, 0.021, xf, 0.104, f - 0.011, 0.003)
    morbida(g, '#26282a/0.3', 0.42, 0.29, 0.002, xf, 0.29, f + 0.003, 0.001)
    g.add(asta([xf - 0.24, 0.695, f + 0.045], [xf + 0.24, 0.695, f + 0.045], tubetto(0.009), materiale('inox')))
    for (const k of [-0.22, 0.22]) g.add(asta([xf + k, 0.695, f], [xf + k, 0.695, f + 0.045], tubetto(0.006), materiale('inox')))
    for (const k of [-0.16, 0.16]) g.add(asta([xf + k, 0.803, f], [xf + k, 0.803, f + 0.026], tubetto(0.019), materiale('ferro')))
    morbida(g, 'legno:' + piano, largo + 0.012, 0.038, fondo + 0.025, 0, y1, 0.0125, 0.004)
    const yp = y1 + 0.038
    morbida(g, 'vetronero', 0.58, 0.006, 0.5, xf, yp, 0.01, 0.002)
    for (const [dx, dz, r] of [[-0.15, -0.11, 0.075], [0.15, -0.11, 0.095], [-0.15, 0.12, 0.095], [0.15, 0.12, 0.075]]) { const q = new THREE.Mesh(new THREE.RingGeometry(r - 0.003, r, 48).rotateX(-Math.PI / 2), tinta('#6d7072', 0.4)); q.position.set(xf + dx, yp + 0.0068, dz + 0.01); g.add(q) }
    const xs = (x2 + x3) / 2 // lavello con gocciolatoio
    morbida(g, 'inox', 0.77, 0.007, 0.48, xs, yp, 0, 0.002)
    morbida(g, '#7f807e/0.35', 0.36, 0.002, 0.37, xs + 0.17, yp + 0.0062, 0.02, 0.001); morbida(g, '#5f605f/0.4', 0.3, 0.002, 0.31, xs + 0.17, yp + 0.0072, 0.02, 0.001)
    g.add(asta([xs + 0.17, yp + 0.008, 0.02], [xs + 0.17, yp + 0.012, 0.02], tubetto(0.03), cromo()))
    for (let i = 0; i < 9; i++) morbida(g, '#8f908e/0.35', 0.28, 0.003, 0.007, xs - 0.2, yp + 0.006, -0.14 + i * 0.038, 0)
    const c = cromo(), xr = xs - 0.02, zr = -0.185
    g.add(asta([xr, yp, zr], [xr, yp + 0.05, zr], tubetto(0.022), c), new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[xr, yp + 0.04, zr], [xr, yp + 0.3, zr], [xr + 0.02, yp + 0.37, zr + 0.04], [xr + 0.06, yp + 0.38, zr + 0.11], [xr + 0.09, yp + 0.32, zr + 0.16], [xr + 0.095, yp + 0.25, zr + 0.17]].map((p) => new THREE.Vector3(...p))), 40, 0.0115, 12), c), asta([xr, yp + 0.05, zr], [xr - 0.06, yp + 0.075, zr + 0.01], tubetto(0.006), c))
    return g
  },
  // pensili, cappa e piastrelle, da agganciare al muro (stesse misure delle basi)
  pensili({ largo = 1.98, colore = '#d3cbc0', schienale = 2.65 }) {
    const g = new THREE.Group(), m = 'laccato:' + colore, a = -largo / 2, x1 = a + 0.57, x2 = x1 + 0.6, x3 = largo / 2, p = 0.34
    const parete = una('p:schienale', () => new THREE.MeshStandardMaterial({ roughness: 0.25, map: trama(512, 512, (t) => {
      t.fillStyle = '#d9d2c8'; t.fillRect(0, 0, 512, 512)
      for (let i = 0; i < 4; i++) { const x = (i % 2) * 256 + 2, y = (i >> 1) * 256 + 2, s = t.createLinearGradient(x, y, x + 252, y + 252); s.addColorStop(0, '#f3efe9'); s.addColorStop(0.5, '#ebe5dd'); s.addColorStop(1, '#f1ede6'); t.fillStyle = s; t.fillRect(x, y, 252, 252) }
      t.strokeStyle = 'rgba(176,160,142,.28)'; t.lineWidth = 3
      for (let i = 0; i < 9; i++) { t.beginPath(); t.moveTo(i * 70 - 60, 512); t.bezierCurveTo(i * 60, 350, i * 80 - 40, 170, i * 66, 0); t.stroke() }
    }) }))
    const geo = new THREE.PlaneGeometry(schienale, 2), uv = geo.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * schienale / 0.4, uv.getY(i) * 5)
    const s = new THREE.Mesh(geo, parete); s.position.set((largo - schienale) / 2, 1.3, 0.003); g.add(s)
    const box = (da, al, y, h, n) => { morbida(g, '#9b9287/0.8', al - da - 0.002, h, p - 0.022, (da + al) / 2, y, p / 2 - 0.011, 0.002); const l = (al - da) / n; for (let i = 0; i < n; i++) morbida(g, m, l - 0.004, h - 0.004, 0.02, da + l * (i + 0.5), y + 0.002, p - 0.01, 0.003) }
    box(a, x1, 1.42, 0.78, 1); box(x2, x3, 1.42, 0.78, 2)
    const xc = (x1 + x2) / 2
    const cappa = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape([[0, 0], [0.48, 0], [0.48, 0.035], [0.22, 0.11], [0, 0.11]].map(([z, y]) => new THREE.Vector2(z, y))), { depth: 0.594, bevelEnabled: false }).translate(0, 0, -0.297).rotateY(-Math.PI / 2), materiale('inox'))
    cappa.position.set(xc, 1.5, 0.005); g.add(cappa)
    morbida(g, '#4f6468/0.15', 0.24, 0.86, 0.22, xc, 1.61, 0.115, 0.004); morbida(g, 'ferro', 0.12, 0.016, 0.003, xc, 1.51, 0.486, 0.001)
    return g
  },
  // orologio: cassa marrone sottile e profonda 4 cm, quadrante bianco incassato, numeri fini
  orologio({ raggio = 0.15, fondo = 0.04 }) {
    const g = new THREE.Group(), cassa = materiale('#2f2019/0.42'), nero = materiale('#17171a/0.45'), q = fondo - 0.013, dentro = raggio - 0.0075
    const viso = propria('orologio', () => ({ roughness: 0.5, map: trama(512, 512, (t) => {
      t.fillStyle = '#fbfaf7'; t.fillRect(0, 0, 512, 512); t.fillStyle = '#26262a'; t.font = '400 47px "Avenir Next", "Century Gothic", Inter, sans-serif'; t.textAlign = 'center'; t.textBaseline = 'middle'
      for (let i = 1; i <= 12; i++) t.fillText(i, 256 + 205 * Math.sin(i * 0.5236), 259 - 205 * Math.cos(i * 0.5236))
    }) }))
    const d = new THREE.Mesh(new THREE.CircleGeometry(dentro + 0.001, 64), viso); d.position.z = q; g.add(d)
    const c = giro([[raggio - 0.004, 0], [raggio - 0.001, 0.002], [raggio, 0.006], [raggio, fondo - 0.004], [raggio - 0.0012, fondo - 0.001], [raggio - 0.0035, fondo], [dentro + 0.0015, fondo - 0.0008], [dentro, fondo - 0.003], [dentro, q - 0.001]], cassa, 1, 72)
    c.rotation.x = Math.PI / 2; g.add(c)
    for (const [ore, lungo, coda, w, z] of [[10.17 / 12, 0.066, 0.012, 0.0046, 0.003], [10 / 60, 0.103, 0.016, 0.0034, 0.0045], [36 / 60, 0.092, 0.024, 0.0011, 0.006]]) {
      const a = ore * Math.PI * 2, l = lungo + coda, m = new THREE.Mesh(new THREE.BoxGeometry(w, l, 0.0008), nero), k = (lungo - coda) / 2
      m.position.set(Math.sin(a) * k, Math.cos(a) * k, q + z); m.rotation.z = -a; g.add(m)
    }
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.007, 20).rotateX(Math.PI / 2), nero); p.position.z = q + 0.0035; g.add(p)
    return g
  },
  placca({ colore = '#fafaf8', led = '#4d5bff' }) {
    const g = new THREE.Group()
    morbida(g, `${colore}/0.2`, 0.12, 0.076, 0.009, 0, -0.038, 0.0045, 0.003)
    if (led) { const o = new THREE.Mesh(new THREE.RingGeometry(0.0055, 0.0085, 24), propria('led' + led, () => ({ color: led, emissive: led, emissiveIntensity: 1.6 }))); o.position.z = 0.0096; g.add(o) }
    return g
  },
  sensore() {
    const g = new THREE.Group()
    morbida(g, 'laccato:#fbfbfa', 0.026, 0.09, 0.0135, 0, -0.045, 0.007, 0.004); morbida(g, 'laccato:#fbfbfa', 0.014, 0.031, 0.0065, 0.026, -0.01, 0.0035, 0.002)
    return g
  },
}
