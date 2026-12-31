// Mobili modellati: ognuno restituisce un gruppo appoggiato a terra, rivolto verso +z.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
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
const AVORIO = '#f4efe6' // avorio opaco delle ante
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

// piumino trapuntato: riquadri gonfi, bordo tondo e falde morbide sui lati liberi
function piumino(l, p, cade, { quadro = 0.36, gonfio = 0.048, falde = 0.016, capo = 0 } = {}) {
  const geo = new THREE.PlaneGeometry(1, 1, 128, 128).rotateX(-Math.PI / 2), q = geo.attributes.position
  const L = l + 2 * cade, P = p + (capo ? 0 : cade), R = 0.055
  const curva = (oltre) => (oltre < (R * Math.PI) / 2 ? [R * Math.sin(oltre / R), R * (1 - Math.cos(oltre / R))] : [R, R + oltre - (R * Math.PI) / 2])
  const cucito = (v) => Math.abs(Math.sin((Math.PI * v) / quadro)) ** 0.42
  for (let i = 0; i < q.count; i++) {
    const a = q.getX(i) * L, b = (q.getZ(i) + 0.5) * P
    const fx = Math.max(0, Math.abs(a) - l / 2), fz = capo ? 0 : Math.max(0, b - p), oltre = Math.min(cade, Math.hypot(fx, fz))
    const [fuori, giu] = curva(oltre), giro = Math.min(1, giu / cade)
    const onda = falde * Math.sin((fz > fx ? a : b) * 15) * giro + falde * 0.5 * Math.sin((fz > fx ? a : b) * 6.5 + 1.3) * giro
    const su = gonfio * cucito(a + quadro / 2) * cucito(b) * (1 - giro * 0.7) + 0.004 * Math.sin(a * 9 + b * 13) * Math.sin(b * 7 - a * 5)
    const k = oltre ? (fuori + onda) / Math.hypot(fx, fz) : 0
    q.setXYZ(i, Math.sign(a) * (Math.min(Math.abs(a), l / 2) + fx * k), su - giu, Math.min(b, capo ? b : p) + fz * k)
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
// i faretti della barra: dove stanno e dove guardano (serve anche ai vetri accesi)
export const teste4 = (largo = 0.8, n = 4) => Array.from({ length: n }, (_, i) => ({ x: (i - (n - 1) / 2) * largo / (n - 0.6), giu: new THREE.Vector3((i - (n - 1) / 2) * largo / (n - 0.6), -0.13, 0), punta: new THREE.Vector3((i - (n - 1) / 2) * 0.22, -1, i % 2 ? 0.5 : -0.5).normalize() }))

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
    const lino = (tinta, chiave) => una('p:' + chiave + tinta, () => { const k = materiale('tessuto:' + tinta).clone(); k.side = THREE.DoubleSide; k.userData = { passo: 0.12 }; return k })
    const tela = lino(lenzuola, 'piumino')
    const stendo = (geo, m, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(0, y, z); g.add(o); return o }
    for (const x of [-1, 1]) { // due guanciali gonfi appoggiati alla testata, e davanti i rulli
      const c = stendo(cuscino(1, 0.34).scale(largo / 2 - 0.09, 0.5, 0.5).rotateX(-Math.PI / 2), tela, 0.645, 0.36)
      c.position.x = x * largo * 0.245; c.rotation.x = 0.22
      const o = asta([x * largo * 0.245 - 0.26, 0.69, 0.6], [x * largo * 0.245 + 0.26, 0.69, 0.6], (l) => new THREE.CapsuleGeometry(0.07, l - 0.1, 10, 24), rullo)
      g.add(o)
    }
    stendo(piumino(largo + 0.02, lungo - 0.66, 0.36), tela, 0.585, 0.68)
    // il risvolto del lenzuolo in cima e una coperta piegata ai piedi
    stendo(piumino(largo + 0.05, 0.2, 0.34, { quadro: 9, gonfio: 0.012, falde: 0.012, capo: 1 }), lino('#fbfaf7', 'risvolto'), 0.648, 0.68)
    stendo(piumino(largo + 0.07, 0.46, 0.34, { quadro: 0.115, gonfio: 0.006, falde: 0.014, capo: 1 }), lino('#c3b29c', 'plaid'), 0.646, lungo - 0.52)
    return g
  },
  // ante battenti; maniglie = numero della fessura (da sinistra) su cui sta ogni maniglia.
  // La cassa e' vuota; le ante stanno in userData.ante (la scena le apre), le prime due sono il vano delle cravatte.
  armadio({ largo = 2.4, alto = 2.3, fondo = 0.6, ante = 5, maniglie = [1, 3, 4], colore = '#e3ded2' }) {
    const g = new THREE.Group(), m = materiale('laccato:' + colore), dentro = tinta('#8d8172'), acciaio = materiale('inox')
    const la = (largo - 0.04) / ante, sp = fondo - 0.03
    morbida(g, dentro, largo - 0.04, alto - 0.04, 0.012, 0, 0.02, -fondo / 2 + 0.008, 0.002)
    for (const x of [-largo / 2 + 0.01, largo / 2 - 0.01]) morbida(g, m, 0.02, alto, sp, x, 0, -0.015, 0.004)
    for (const y of [0, alto - 0.04]) morbida(g, m, largo - 0.02, 0.04, sp, 0, y, -0.015, 0.004)
    morbida(g, dentro, 0.018, alto - 0.06, sp - 0.05, -largo / 2 + 0.02 + la * 2, 0.03, -0.03, 0.002)
    morbida(g, dentro, la * (ante - 2) - 0.02, 0.022, sp - 0.05, -largo / 2 + 0.02 + la * (ante + 2) / 2, alto / 2, -0.03, 0.002)
    g.add(asta([-largo / 2 + 0.02, alto - 0.34, -0.03], [-largo / 2 + 0.02 + la * 2, alto - 0.34, -0.03], tubetto(0.012), acciaio))
    g.userData.ante = Array.from({ length: ante }, (_, i) => {
      const sinistra = -largo / 2 + 0.02 + la * i, verso = maniglie.includes(i) ? -1 : 1 // 1 = cardine a sinistra
      const anta = new THREE.Group(), x = verso * la / 2
      anta.position.set(verso === 1 ? sinistra : sinistra + la, 0, fondo / 2 - 0.012)
      morbida(anta, m, la - 0.008, alto - 0.07, 0.022, x, 0.05, 0, 0.004)
      if (verso === -1) morbida(anta, acciaio, 0.018, 1.15, 0.03, x - la / 2 + 0.02, 0.2, 0.024, 0.005)
      anta.userData = { verso, apre: i < 2 }
      return anta
    })
    g.userData.vano = { x: -largo / 2 + 0.02 + la, largo: la * 2, alto, fondo }
    g.add(...g.userData.ante)
    return g
  },
  // paralume cilindrico di listelli piegati: entrano sopra e sotto, sul fianco fanno un arco
  // barra a soffitto con faretti a cilindro orientabili; y = soffitto
  faretti({ largo = 0.8, teste = 4, colore = '#a8a196/0.42' }) {
    const g = new THREE.Group(), m = materiale(colore)
    morbida(g, m, largo, 0.022, 0.05, 0, -0.03, 0, 0.008); morbida(g, m, 0.13, 0.02, 0.09, 0, -0.014, 0, 0.008)
    for (const { x, giu, punta } of teste4(largo, teste)) {
      g.add(asta([x, -0.03, 0], [x, giu.y, 0], tubetto(0.006), m), asta(giu.clone().addScaledVector(punta, -0.045).toArray(), giu.clone().addScaledVector(punta, 0.075).toArray(), tubetto(0.033, 0.036), m))
    }
    return g
  },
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
  // lavasciuga nera slim (60 x 85 x 48): frontale a vetro, manopola al centro, display, grande oblo' scuro; senza marchi
  lavatrice({ largo = 0.6, alto = 0.85, fondo = 0.48 }) {
    const g = new THREE.Group(), f = fondo / 2
    const nero = tinta('#1d1e21', 0.32), lucido = tinta('#08090b', 0.08), filo = tinta('#4a4c51', 0.3), chiaro = tinta('#aeb4bd', 0.4)
    morbida(g, nero, largo, alto, fondo, 0, 0, 0, 0.018)
    // fascia dei comandi
    morbida(g, lucido, largo - 0.016, 0.125, 0.01, 0, alto - 0.14, f, 0.004)
    morbida(g, filo, 0.165, 0.085, 0.004, -0.19, alto - 0.12, f + 0.005, 0.002)
    morbida(g, nero, 0.159, 0.079, 0.004, -0.19, alto - 0.117, f + 0.0065, 0.002)
    g.add(asta([0, alto - 0.078, f], [0, alto - 0.078, f + 0.035], tubetto(0.036), cromo()), asta([0, alto - 0.078, f + 0.033], [0, alto - 0.078, f + 0.039], tubetto(0.029), lucido))
    for (const [x, y, l] of [[0.15, -0.055, 0.1], [0.125, -0.085, 0.05], [0.19, -0.085, 0.05], [0.235, -0.055, 0.025]]) morbida(g, chiaro, l, 0.008, 0.002, x, alto + y, f + 0.006, 0.001)
    // oblo': ghiera nera, filo cromato, vetro scuro bombato e maniglia a destra
    const cerchio = (raggio, spesso, m, z) => { const o = new THREE.Mesh(new THREE.TorusGeometry(raggio, spesso, 16, 56), m); o.position.set(0, 0.385, f + z); g.add(o) }
    cerchio(0.205, 0.028, lucido, 0.012); cerchio(0.232, 0.006, materiale('cromo'), 0.012); cerchio(0.162, 0.008, filo, 0.026)
    const vetro = new THREE.Mesh(new THREE.SphereGeometry(0.185, 36, 20), tinta('#15181d', 0.05)); vetro.scale.z = 0.26; vetro.position.set(0, 0.385, f)
    g.add(vetro)
    morbida(g, 'cromo', 0.022, 0.11, 0.018, 0.222, 0.33, f + 0.032, 0.008)
    morbida(g, lucido, largo - 0.03, 0.006, 0.004, 0, 0.085, f, 0.001)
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
  robot({ largo = 0.253, fondo = 0.405, alto = 0.336 }) { // robot da cucina: base bassa con grande schermo, boccale isolato
    const g = new THREE.Group(), nero = materiale('#17181a/0.34'), satin = materiale('#222427/0.62'), acciaio = materiale('#c2c4c4/0.2'), m = fondo / 2, hb = 0.122, zb = -0.062
    // base: fianco morbido, fronte inclinato, bordo arrotondato
    const f = new THREE.Shape()
    f.moveTo(-m + 0.012, 0.006); f.lineTo(m - 0.014, 0.006); f.quadraticCurveTo(m, 0.006, m - 0.003, 0.022); f.lineTo(m - 0.112, hb - 0.008); f.quadraticCurveTo(m - 0.119, hb, m - 0.132, hb); f.lineTo(-m + 0.034, hb); f.quadraticCurveTo(-m + 0.008, hb, -m + 0.004, hb - 0.03); f.lineTo(-m, 0.02); f.quadraticCurveTo(-m, 0.006, -m + 0.012, 0.006)
    const b = 0.012, corpo = new THREE.Mesh(toCreasedNormals(new THREE.ExtrudeGeometry(f, { depth: largo - 2 * b, bevelThickness: b, bevelSize: b * 0.8, bevelOffset: -b * 0.8, bevelSegments: 5, curveSegments: 10 }), 0.5).translate(0, 0, b - largo / 2).rotateY(-Math.PI / 2), nero)
    g.add(corpo)
    for (const x of [-1, 1]) for (const z of [-1, 1]) g.add(asta([x * 0.095, 0, z * 0.155], [x * 0.095, 0.008, z * 0.155], tubetto(0.014), satin))
    // schermo da 10 pollici, vetro a filo
    const incl = Math.atan2(hb - 0.03, 0.109), fronte = new THREE.Group()
    fronte.position.set(0, 0.0715, m - 0.0555); fronte.rotation.x = -(Math.PI / 2 - incl)
    const vetro = new THREE.Mesh(new RoundedBoxGeometry(0.232, 0.142, 0.004, 3, 0.0019), materiale('#0c0d0e/0.45')); vetro.position.z = 0.0005
    const schermo = new THREE.Mesh(new THREE.PlaneGeometry(0.212, 0.126), una('p:schermo', () => new THREE.MeshBasicMaterial({ map: trama(640, 380, (t) => {
      t.fillStyle = '#101214'; t.fillRect(0, 0, 640, 380); t.textAlign = 'center'; t.textBaseline = 'middle'
      for (const [x, v, n, c, q] of [[120, '12:00', 'tempo', '#7fd6c2', 0.7], [320, '95°', 'calore', '#f0a35c', 0.55], [520, '3', 'velocità', '#8fb8f0', 0.35]]) {
        t.lineWidth = 9; t.strokeStyle = '#2a2e32'; t.beginPath(); t.arc(x, 165, 78, 0, 7); t.stroke()
        t.strokeStyle = c; t.lineCap = 'round'; t.beginPath(); t.arc(x, 165, 78, -Math.PI / 2, -Math.PI / 2 + q * Math.PI * 2); t.stroke()
        t.fillStyle = '#fff'; t.font = '600 42px Inter, sans-serif'; t.fillText(v, x, 165); t.fillStyle = '#9aa0a5'; t.font = '500 22px Inter, sans-serif'; t.fillText(n, x, 278)
      }
      t.fillStyle = '#2f7f70'; t.beginPath(); t.roundRect(230, 315, 180, 44, 22); t.fill(); t.fillStyle = '#fff'; t.font = '600 22px Inter, sans-serif'; t.fillText('Avvia', 320, 338)
    }) })))
    schermo.position.z = 0.0028; fronte.add(vetro, schermo); g.add(fronte)
    // boccale: camicia isolante svasata a pieghe, bordo in acciaio, manico chiuso
    const p = new THREE.CylinderGeometry(0.0985, 0.079, 0.165, 180, 8, true), q = p.attributes.position
    for (let i = 0; i < q.count; i++) { const x = q.getX(i), z = q.getZ(i), y = (q.getY(i) + 0.0825) / 0.165, k = 1 + 0.017 * Math.min(1, 6 * y * (1 - y) + 0.15) * Math.cos(Math.atan2(z, x) * 36); q.setXYZ(i, x * k, q.getY(i), z * k) }
    p.computeVertexNormals()
    const boccale = new THREE.Mesh(p, satin); boccale.position.set(0, hb + 0.09, zb); g.add(boccale)
    const sede = giro([[0.108, 0], [0.108, 0.003], [0.1, 0.0075], [0.084, 0.009], [0.08, 0.004]], satin, 1, 64); sede.position.set(0, hb - 0.0015, zb); g.add(sede)
    const orlo = giro([[0.0975, 0], [0.1015, 0.001], [0.1025, 0.006], [0.1, 0.0095], [0.096, 0.0095]], acciaio, 1, 72); orlo.position.set(0, hb + 0.1715, zb); g.add(orlo)
    const coperchio = giro([[0.0985, 0], [0.099, 0.006], [0.094, 0.0125], [0.07, 0.0165], [0.04, 0.0175], [0.0385, 0.013], [0, 0.013]], nero, 1, 72); coperchio.position.set(0, hb + 0.181, zb); g.add(coperchio)
    const tappo = giro([[0.0375, 0], [0.0375, 0.012], [0.034, 0.0165], [0.02, 0.018], [0, 0.018]], materiale('#3b3f43/0.16'), 1, 48); tappo.position.set(0, alto - 0.018, zb); g.add(tappo)
    const manico = new THREE.CatmullRomCurve3([[0, hb + 0.158, -0.092], [0, hb + 0.166, -0.128], [0, hb + 0.15, -0.146], [0, hb + 0.09, -0.142], [0, hb + 0.034, -0.126], [0, hb + 0.022, -0.082]].map(([x, y, z]) => new THREE.Vector3(x, y, z)), false, 'centripetal')
    const mg = new THREE.TubeGeometry(manico, 48, 0.0105, 14).scale(1.35, 1, 1), mano = new THREE.Mesh(mg, nero); mano.position.z = zb; mano.rotation.y = -Math.PI / 2; g.add(mano)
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
    // lo schermo ha un materiale suo: si illumina quando la TV vera e' accesa (immagine inventata, senza marchi)
    const vetro = una('p:tv', () => new THREE.MeshStandardMaterial({ color: '#08090a', roughness: 0.12, metalness: 0.2, emissive: '#ffffff', emissiveIntensity: 0, emissiveMap: trama(512, 288, (t, L, A) => {
      const cielo = t.createLinearGradient(0, 0, L * 0.3, A)
      cielo.addColorStop(0, '#1d3b72'); cielo.addColorStop(0.55, '#5b6fb5'); cielo.addColorStop(1, '#f0a875')
      t.fillStyle = cielo; t.fillRect(0, 0, L, A)
      for (const [y, colore] of [[0.66, '#3c3f6e'], [0.8, '#1f2245']]) {
        t.fillStyle = colore; t.beginPath(); t.moveTo(0, A)
        for (let x = 0; x <= L; x += 16) t.lineTo(x, A * y + Math.sin(x / 70 + y * 9) * A * 0.07)
        t.lineTo(L, A); t.fill()
      }
    }) }))
    g.userData.schermo = vetro
    morbida(g, vetro, largo - 0.018, alto - 0.026, 0.003, 0, 0.018, 0.0638, 0.001); morbida(g, 'cromo', 0.05, 0.004, 0.002, 0, 0.006, 0.064, 0.001)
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
  frigo({ largo = 0.545, alto = 1.825, fondo = 0.602 }) { // Candy Fresco CNCQ2T518EX
    const g = new THREE.Group(), f = fondo / 2, taglio = alto * 0.42
    morbida(g, '#8e8e8a/0.5', largo, alto, fondo - 0.06, 0, 0, -0.03, 0.008)
    morbida(g, 'inox', largo - 0.004, taglio - 0.04, 0.058, 0, 0.03, f - 0.03, 0.01); morbida(g, 'inox', largo - 0.004, alto - taglio - 0.02, 0.058, 0, taglio + 0.012, f - 0.03, 0.01)
    morbida(g, '#1b1c1d/0.55', largo - 0.004, 0.026, 0.05, 0, taglio - 0.012, f - 0.029, 0.002) // fascia scura fra le due porte
    return g
  },
  // cucina lineare da 195: base 45 con cassetto, forno 60, lavello 90 a due ante; zoccolo 12, basi 72, piano 4
  cucina({ largo = 1.95, fondo = 0.6, colore = AVORIO, piano = '#d3b690' }) {
    const g = new THREE.Group(), f = fondo / 2, m = 'opaco:' + colore, all = materiale('#b9babb/0.32'), buio = materiale('#4c4844/0.9')
    const a = -largo / 2, x1 = a + 0.45, x2 = x1 + 0.6, x3 = largo / 2, z0 = 0.12, y1 = 0.84, yp = 0.88, xf = (x1 + x2) / 2, xs = (x2 + x3) / 2, w = -fondo / 2 + 0.018
    morbida(g, 'opaco:' + colore, largo, z0 - 0.004, 0.016, 0, 0, f - 0.066, 0.001) // zoccolo rientrato
    morbida(g, buio, x2 - a - 0.01, y1 - z0 - 0.002, fondo - 0.045, (a + x2) / 2 + 0.005, z0 + 0.001, -0.0215, 0); morbida(g, buio, x3 - x2 - 0.01, 0.5, fondo - 0.045, xs - 0.005, z0 + 0.001, -0.0215, 0) // sotto la vasca resta spazio
    for (const x of [a + 0.009, x3 - 0.009]) morbida(g, m, 0.018, y1 - z0, fondo - 0.024, x, z0, -0.012, 0.001)
    // anta con presa a gola: bordo alto smussato e canalina in alluminio dietro
    const anta = (da, al, b, h) => {
      const l = al - da - 0.004, cx = (da + al) / 2, q = new THREE.Shape([[0, 0], [0.021, 0], [0.021, h - 0.02], [0.008, h], [0, h]].map(([z, y]) => new THREE.Vector2(z, y)))
      const o = new THREE.Mesh(new THREE.ExtrudeGeometry(q, { depth: l - 0.002, bevelThickness: 0.001, bevelSize: 0.001, bevelOffset: -0.001, bevelSegments: 1 }).translate(0, 0, 0.001 - l / 2).rotateY(-Math.PI / 2), materiale(m))
      o.position.set(cx, b, f - 0.022); g.add(o)
      morbida(g, all, l + 0.004, 0.024, 0.004, cx, b + h, f - 0.026, 0)
      morbida(g, all, l + 0.004, 0.003, 0.014, cx, b + h + 0.021, f - 0.017, 0)
    }
    anta(a + 0.001, x1, z0 + 0.002, 0.512); anta(a + 0.001, x1, 0.66, 0.155)
    anta(x2, xs, z0 + 0.002, 0.693); anta(xs, x3 - 0.001, z0 + 0.002, 0.693)
    // forno da incasso
    morbida(g, m, 0.596, 0.112, 0.021, xf, z0 + 0.002, f - 0.011, 0.002)
    morbida(g, 'inox', 0.594, 0.112, 0.024, xf, 0.722, f - 0.01, 0.003); morbida(g, 'vetronero', 0.594, 0.478, 0.028, xf, 0.238, f - 0.009, 0.004)
    morbida(g, '#1c1e20/0.12', 0.44, 0.27, 0.0015, xf, 0.31, f + 0.0055, 0.0005)
    for (const y of [0.37, 0.45, 0.52]) morbida(g, '#55585a/0.5', 0.41, 0.0018, 0.0006, xf, y, f + 0.0066, 0) // griglie dietro il vetro
    g.add(asta([xf - 0.255, 0.675, f + 0.048], [xf + 0.255, 0.675, f + 0.048], tubetto(0.0085), materiale('inox')))
    for (const k of [-0.225, 0.225]) g.add(asta([xf + k, 0.675, f + 0.003], [xf + k, 0.675, f + 0.048], tubetto(0.0055), materiale('inox')))
    for (const k of [-0.15, 0.15]) {
      g.add(asta([xf + k, 0.778, f], [xf + k, 0.778, f + 0.006], tubetto(0.0245), materiale('inox')), asta([xf + k, 0.778, f + 0.006], [xf + k, 0.778, f + 0.026], tubetto(0.0175, 0.019), materiale('ferro')))
      morbida(g, '#e8e8e6/0.5', 0.002, 0.013, 0.001, xf + k, 0.78, f + 0.0265, 0)
    }
    // piano in rovere da 4 cm, aperto dove c'e' la vasca
    const legno = 'legno:' + piano, vx = xs + 0.19, vl = 0.35, vp = 0.39, vz = 0.02, h = yp - y1, zf = f + 0.012, zb = -f, A = a - 0.004, B = x3 + 0.004
    morbida(g, legno, vx - vl / 2 - A, h, zf - zb, (A + vx - vl / 2) / 2, y1, (zf + zb) / 2, 0.002); morbida(g, legno, B - vx - vl / 2, h, zf - zb, (B + vx + vl / 2) / 2, y1, (zf + zb) / 2, 0.002)
    morbida(g, legno, vl, h, zf - vz - vp / 2, vx, y1, (zf + vz + vp / 2) / 2, 0.002); morbida(g, legno, vl, h, vz - vp / 2 - zb, vx, y1, (zb + vz - vp / 2) / 2, 0.002)
    morbida(g, 'inox', largo, 0.022, 0.012, 0, yp, w - 0.012, 0.002) // alzatina
    // induzione
    morbida(g, '#0d0e0f/0.28', 0.58, 0.006, 0.5, xf, yp, 0.012, 0.002)
    const anello = (x, z, r, s = 0.0022, op = 0.55) => { const q = new THREE.Mesh(new THREE.RingGeometry(r - s, r, 56).rotateX(-Math.PI / 2), tinta('#8b8f92', op)); q.position.set(x, yp + 0.0068, z); g.add(q) }
    for (const [dx, dz, r] of [[-0.148, -0.105, 0.072], [0.148, -0.105, 0.092], [-0.148, 0.115, 0.092], [0.148, 0.115, 0.072]]) { anello(xf + dx, dz + 0.012, r); anello(xf + dx, dz + 0.012, 0.012, 0.0016) }
    for (let n = -3; n <= 3; n++) anello(xf + n * 0.03, 0.24, 0.0055, 0.0014)
    // lavello inox: bordo, vasca vera con piletta, gocciolatoio rigato a sinistra
    const X0 = xs - 0.4, X1 = xs + 0.405, Z0 = -0.225, Z1 = 0.245, satinato = materiale('#9fa2a3/0.42')
    const lastra = new THREE.Shape(), foro = new THREE.Path(), tondo = (p, x0, y0, x1, y2, r) => { p.moveTo(x0 + r, y0); p.lineTo(x1 - r, y0); p.quadraticCurveTo(x1, y0, x1, y0 + r); p.lineTo(x1, y2 - r); p.quadraticCurveTo(x1, y2, x1 - r, y2); p.lineTo(x0 + r, y2); p.quadraticCurveTo(x0, y2, x0, y2 - r); p.lineTo(x0, y0 + r); p.quadraticCurveTo(x0, y0, x0 + r, y0) }
    tondo(lastra, X0, -Z1, X1, -Z0, 0.012); tondo(foro, vx - vl / 2 + 0.006, -(vz + vp / 2 - 0.006), vx + vl / 2 - 0.006, -(vz - vp / 2 + 0.006), 0.045); lastra.holes.push(foro)
    const bordo = new THREE.Mesh(new THREE.ExtrudeGeometry(lastra, { depth: 0.004, bevelThickness: 0.0015, bevelSize: 0.0015, bevelOffset: -0.0015, bevelSegments: 2, curveSegments: 8 }).rotateX(-Math.PI / 2), satinato)
    bordo.position.y = yp + 0.001; g.add(bordo)
    const pareti = new THREE.Mesh(new THREE.ExtrudeGeometry((() => { const e = new THREE.Shape(); tondo(e, vx - vl / 2 + 0.0055, -(vz + vp / 2 - 0.0055), vx + vl / 2 - 0.0055, -(vz - vp / 2 + 0.0055), 0.045); const v = new THREE.Path(); tondo(v, vx - vl / 2 + 0.007, -(vz + vp / 2 - 0.007), vx + vl / 2 - 0.007, -(vz - vp / 2 + 0.007), 0.044); e.holes.push(v); return e })(), { depth: 0.165, bevelEnabled: false, curveSegments: 10 }).rotateX(-Math.PI / 2), materiale('#9b9d9d/0.34'))
    pareti.position.y = yp - 0.163; g.add(pareti)
    morbida(g, '#8e9090/0.36', vl - 0.01, 0.004, vp - 0.01, vx, yp - 0.166, vz, 0.001)
    g.add(asta([vx, yp - 0.162, vz], [vx, yp - 0.158, vz], tubetto(0.04), cromo()), asta([vx, yp - 0.158, vz], [vx, yp - 0.157, vz], tubetto(0.024), materiale('ferro')))
    for (let n = 0; n < 11; n++) morbida(g, '#b3b6b7/0.4', 0.3, 0.0035, 0.007, X0 + 0.19, yp + 0.0045, -0.155 + n * 0.033, 0.0015)
    // miscelatore alto
    const c = materiale('#a9abab/0.24'), xr = vx - vl / 2 - 0.012, zr = -0.165, curva = [[xr, yp + 0.05, zr], [xr, yp + 0.27, zr]]
    for (let n = 1; n <= 8; n++) { const t = (n / 8) * Math.PI * 0.9; curva.push([xr + 0.055 * (1 - Math.cos(t)), yp + 0.27 + 0.085 * Math.sin(t), zr + 0.075 * (1 - Math.cos(t))]) }
    const fine = curva.at(-1)
    g.add(asta([xr, yp + 0.005, zr], [xr, yp + 0.012, zr], tubetto(0.026), c), asta([xr, yp + 0.012, zr], [xr, yp + 0.095, zr], tubetto(0.0185), c), new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(curva.map((p) => new THREE.Vector3(...p))), 56, 0.0115, 16), c), asta(fine, [fine[0] + 0.004, fine[1] - 0.085, fine[2] + 0.005], tubetto(0.0145, 0.0135), c), asta([xr, yp + 0.07, zr], [xr - 0.03, yp + 0.074, zr], tubetto(0.0125), c), asta([xr - 0.03, yp + 0.074, zr], [xr - 0.045, yp + 0.135, zr + 0.005], tubetto(0.0045), c))
    return g
  },
  // pensili da 72 (45 e 90 a due ante), cappa da 60 e piastrelle, da agganciare al muro
  pensili({ largo = 1.95, colore = AVORIO, schienale = 2.65 }) {
    const g = new THREE.Group(), m = 'opaco:' + colore, a = -largo / 2, x1 = a + 0.45, x2 = x1 + 0.6, x3 = largo / 2, p = 0.33, y0 = 1.44, h = 0.72
    const parete = una('p:schienale', () => new THREE.MeshStandardMaterial({ roughness: 0.25, map: trama(512, 512, (t) => {
      t.fillStyle = '#d9d2c8'; t.fillRect(0, 0, 512, 512)
      for (let i = 0; i < 4; i++) { const x = (i % 2) * 256 + 2, y = (i >> 1) * 256 + 2, s = t.createLinearGradient(x, y, x + 252, y + 252); s.addColorStop(0, '#f3f1ed'); s.addColorStop(0.5, '#ebe8e3'); s.addColorStop(1, '#f1efeb'); t.fillStyle = s; t.fillRect(x, y, 252, 252) }
      t.strokeStyle = 'rgba(170,164,158,.17)'; t.lineWidth = 3
      for (let i = 0; i < 9; i++) { t.beginPath(); t.moveTo(i * 70 - 60, 512); t.bezierCurveTo(i * 60, 350, i * 80 - 40, 170, i * 66, 0); t.stroke() }
    }) }))
    const geo = new THREE.PlaneGeometry(schienale, 2), uv = geo.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * schienale / 0.4, uv.getY(i) * 5)
    const s = new THREE.Mesh(geo, parete); s.position.set((largo - schienale) / 2, 1.3, 0.003); g.add(s)
    const bx = (largo - schienale) / 2 - schienale / 2 // piastrelle decorate, allineate alla griglia da 20
    const decoro = una('p:decoro', () => new THREE.MeshStandardMaterial({ roughness: 0.25, map: trama(128, 128, (t) => {
      t.fillStyle = '#ece9e4'; t.fillRect(0, 0, 128, 128); t.translate(64, 64); t.rotate(Math.PI / 4)
      t.strokeStyle = '#a79c90'; t.lineWidth = 3; t.strokeRect(-30, -30, 60, 60); t.fillStyle = '#c4bab0'; t.fillRect(-22, -22, 44, 44); t.strokeStyle = '#8d8175'; t.lineWidth = 2
      for (let i = 0; i < 4; i++) { t.rotate(Math.PI / 2); t.beginPath(); t.ellipse(10, 0, 9, 4, 0, 0, 7); t.stroke() }
    }) }))
    for (const [n, r] of [[4, 5], [7, 4], [10, 5], [12, 4]]) { const d = new THREE.Mesh(new THREE.PlaneGeometry(0.192, 0.192), decoro); d.position.set(bx + n * 0.2 + 0.1, 0.3 + r * 0.2 - 0.1, 0.0045); g.add(d) }
    const box = (da, al, n) => {
      morbida(g, m, al - da - 0.001, h, p - 0.024, (da + al) / 2, y0, (p - 0.024) / 2, 0.001)
      const l = (al - da) / n
      for (let i = 0; i < n; i++) { // anta che scende di poco sotto il mobile: e' la presa
        const x = da + l * (i + 0.5)
        morbida(g, m, l - 0.004, h + 0.008, 0.021, x, y0 - 0.012, p - 0.0105, 0.002); morbida(g, '#f3eee4/0.5', l - 0.006, 0.006, 0.012, x, y0 - 0.0175, p - 0.0135, 0.001)
      }
    }
    box(a, x1, 1); box(x2, x3, 2)
    // cappa: visiera inclinata con bordo, comandi, filtri e camino riflettente
    const xc = (x1 + x2) / 2, yc = 1.55
    const cappa = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape([[0, 0], [0.47, 0], [0.475, 0.004], [0.475, 0.038], [0.468, 0.044], [0.22, 0.1], [0, 0.1]].map(([z, y]) => new THREE.Vector2(z, y))), { depth: 0.588, bevelThickness: 0.002, bevelSize: 0.002, bevelOffset: -0.002, bevelSegments: 2 }).translate(0, 0, -0.294).rotateY(-Math.PI / 2), materiale('#a4a7a8/0.4'))
    cappa.position.set(xc, yc, 0.005); g.add(cappa)
    morbida(g, 'ferro', 0.13, 0.014, 0.002, xc, yc + 0.013, 0.481, 0.001)
    for (let i = 0; i < 5; i++) g.add(asta([xc - 0.05 + i * 0.025, yc + 0.02, 0.481], [xc - 0.05 + i * 0.025, yc + 0.02, 0.4845], tubetto(0.004), materiale('inox')))
    for (const k of [-0.145, 0.145]) morbida(g, '#8b8d8e/0.5', 0.27, 0.003, 0.33, xc + k, yc - 0.002, 0.23, 0.001)
    morbida(g, '#3c494e/0.14', 0.25, 0.56, 0.22, xc, yc + 0.1, 0.115, 0.003); morbida(g, '#2c363a/0.3', 0.252, 0.002, 0.222, xc, yc + 0.38, 0.115, 0)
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
  movimento() { // sensore di movimento: scatoletta con la lente
    const g = new THREE.Group()
    morbida(g, 'laccato:#fbfbfa', 0.05, 0.07, 0.022, 0, -0.035, 0.011, 0.01); morbida(g, 'laccato:#dcdcda', 0.03, 0.03, 0.012, 0, -0.015, 0.024, 0.006)
    return g
  },
  termometro() { // termometro Zigbee: quadratino con il piccolo schermo
    const g = new THREE.Group()
    morbida(g, 'laccato:#fbfbfa', 0.055, 0.055, 0.018, 0, -0.027, 0.009, 0.008); morbida(g, 'laccato:#c9d3cf', 0.042, 0.03, 0.004, 0, -0.01, 0.018, 0.002)
    return g
  },
  // assistente con schermo da 5,5 pollici, 147 x 82 x 91 mm: vetro nero inclinato e dietro il corpo in tessuto antracite; senza marchi
  alexa() {
    const g = new THREE.Group(), stoffa = materiale('tessuto:#3a3c40'), nero = tinta('#0b0c0e', 0.12), piega = 0.38
    const lato = new THREE.Shape()
    lato.moveTo(0.036, 0); lato.lineTo(0.008, 0.076); lato.quadraticCurveTo(-0.012, 0.078, -0.028, 0.058); lato.quadraticCurveTo(-0.045, 0.034, -0.044, 0.012); lato.quadraticCurveTo(-0.043, 0, -0.032, 0); lato.closePath()
    const corpo = new THREE.ExtrudeGeometry(lato, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.009, bevelSize: 0.004, bevelOffset: -0.004, bevelSegments: 5, curveSegments: 14 })
    g.add(new THREE.Mesh(toCreasedNormals(corpo.translate(0, 0, -0.06).rotateY(-Math.PI / 2), 0.7), stoffa))
    morbida(g, tinta('#17181a', 0.7), 0.11, 0.003, 0.06, 0, 0, 0, 0.001) // base di gomma
    const fronte = new THREE.Group()
    fronte.position.set(0, 0.041, 0.0265); fronte.rotation.x = -piega; g.add(fronte)
    morbida(fronte, nero, 0.147, 0.085, 0.009, 0, -0.0425, 0, 0.0042)
    const schermo = propria('schermo-alexa', () => {
      const map = trama(512, 256, (t) => { // sfondo inventato: colline al tramonto e una riga di testo finta
        const s = t.createLinearGradient(0, 0, 0, 256); s.addColorStop(0, '#26346a'); s.addColorStop(0.55, '#a8688c'); s.addColorStop(1, '#f0a878'); t.fillStyle = s; t.fillRect(0, 0, 512, 256)
        for (const [y, a, c] of [[178, 26, '#6d4a78'], [206, 18, '#46365f'], [232, 12, '#2a2444']]) { t.fillStyle = c; t.beginPath(); t.moveTo(0, 256); for (let x = 0; x <= 512; x += 16) t.lineTo(x, y + a * Math.sin(x / 74 + y)); t.lineTo(512, 256); t.fill() }
        t.fillStyle = 'rgba(255,255,255,.92)'; t.beginPath(); t.roundRect(36, 40, 150, 26, 13); t.fill(); t.fillStyle = 'rgba(255,255,255,.55)'; t.beginPath(); t.roundRect(36, 80, 96, 13, 6.5); t.fill()
      })
      return { color: '#000', map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.85, roughness: 0.2 }
    })
    const vetro = new THREE.Mesh(new THREE.PlaneGeometry(0.125, 0.0625), schermo); vetro.position.set(-0.004, 0, 0.0047); fronte.add(vetro)
    const occhio = new THREE.Mesh(new THREE.CircleGeometry(0.0022, 20), tinta('#30343c', 0.05)); occhio.position.set(0.0655, 0.026, 0.0048); fronte.add(occhio)
    for (const x of [-0.03, -0.012, 0.012]) morbida(g, nero, 0.011, 0.0015, 0.005, x, 0.077, -0.004, 0.0006) // tasti sopra
    return g
  },
  contatore() { // presa a muro con dentro il misuratore: placca, spina con il cavo che scende e spia dei consumi
    const g = new THREE.Group(), nero = tinta('#1b1c1e', 0.45), bianco = 'laccato:#fbfbfa'
    morbida(g, bianco, 0.12, 0.084, 0.01, 0, -0.042, 0.005, 0.004)
    morbida(g, 'laccato:#e9e9e6', 0.088, 0.054, 0.003, 0, -0.027, 0.0105, 0.002)
    g.add(asta([-0.014, 0, 0.01], [-0.014, 0, 0.034], tubetto(0.021), nero), asta([-0.014, -0.004, 0.028], [-0.014, -0.05, 0.034], tubetto(0.007), nero))
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.014, -0.045, 0.033], [0.02, -0.1, 0.034], [0.12, -0.145, 0.028], [0.27, -0.2, 0.012]].map((v) => new THREE.Vector3(...v))), 24, 0.0042, 8), nero))
    const spia = new THREE.MeshStandardMaterial({ color: '#30b94f', emissive: '#30d158', emissiveIntensity: 0.12, roughness: 0.4 })
    const luce = new THREE.Mesh(new THREE.CircleGeometry(0.0045, 20), spia); luce.position.set(0.031, 0, 0.0126); g.add(luce)
    g.userData.spia = spia
    return g
  },
  modem({ colore = '#222326' }) { // scatola scura fissata al muro, con la spia
    const g = new THREE.Group(), m = materiale(`laccato:${colore}`)
    morbida(g, m, 0.17, 0.21, 0.045, 0, 0, 0.023, 0.014)
    const spia = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.006, 0.002), propria('spia-modem', () => ({ color: '#e8f4ff', emissive: '#e8f4ff', emissiveIntensity: 1.2 })))
    spia.position.set(0, 0.148, 0.0463); g.add(spia)
    return g
  },
  sirena() { // sirena Zigbee tonda, 81 x 81 x 35 mm, in piedi e rivolta verso +z
    const g = new THREE.Group(), R = 0.0405, c = new THREE.Group()
    c.position.y = R; g.add(c)
    const bianco = materiale('laccato:#f6f6f4')
    const rosso = () => new THREE.MeshStandardMaterial({ color: '#a8171d', roughness: 0.14, emissive: '#ff1f14', emissiveIntensity: 0 })
    const scuro = propria('sirena-fori', () => ({ color: '#4a4a4e', roughness: 0.6 }))
    const tornito = (punti, m) => { const o = new THREE.Mesh(new THREE.LatheGeometry(punti.map(([r, y]) => new THREE.Vector2(r, y)), 72).rotateX(Math.PI / 2), m); c.add(o) }
    tornito([[0, -0.0175], [0.0372, -0.0175], [0.0397, -0.0162], [R, -0.0138], [R, 0.0138], [0.0398, 0.0163], [0.0386, 0.0175], [0.0371, 0.0175]], bianco) // corpo
    const anello = rosso() // l'anello rosso lucido: e' quello che lampeggia
    tornito([[0.0371, 0.0174], [0.036, 0.0187], [0.0335, 0.0194], [0.0305, 0.0192], [0.0285, 0.0184]], anello)
    tornito([[0.0285, 0.0184], [0, 0.0184]], bianco) // corona forata
    const fori = []
    for (const [r, n] of [[0.025, 52], [0.0223, 46], [0.0196, 40]]) for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      fori.push(new THREE.CircleGeometry(0.00072, 8).translate(Math.cos(a) * r, Math.sin(a) * r, 0.01848))
    }
    for (const [dentro, fuori, z] of [[0.037, 0.03735, 0.01765], [0.02825, 0.02865, 0.0187], [0.01645, 0.0168, 0.01865]]) fori.push(new THREE.RingGeometry(dentro, fuori, 72).translate(0, 0, z)) // fughe
    c.add(new THREE.Mesh(mergeGeometries(fori), scuro))
    tornito([[0.0165, 0.0184], [0.016, 0.0192], [0.012, 0.0196], [0, 0.0197]], rosso()) // disco centrale
    // sotto: tasto, presa USB e interruttore
    const giu = (x) => -Math.sqrt(R * R - x * x)
    const tasto = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0022, 0.002, 16), bianco)
    tasto.position.set(-0.019, giu(-0.019), 0); c.add(tasto)
    const presa = new THREE.Mesh(new RoundedBoxGeometry(0.0098, 0.0016, 0.0038, 2, 0.0007), scuro)
    presa.position.set(0, -R, 0); c.add(presa)
    const sede = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.0012, 0.0042), scuro)
    sede.position.set(0.018, giu(0.018) - 0.0002, 0); c.add(sede)
    const leva = new THREE.Mesh(new RoundedBoxGeometry(0.0045, 0.003, 0.0036, 2, 0.001), bianco)
    leva.position.set(0.02, giu(0.02) - 0.0008, 0); c.add(leva)
    g.userData.lente = anello
    return g
  },
  centralina() { // ponte Zigbee: scatoletta piatta con la spia
    const g = new THREE.Group()
    morbida(g, 'laccato:#f7f7f5', 0.12, 0.032, 0.12, 0, 0, 0, 0.014)
    const spia = new THREE.Mesh(new THREE.CircleGeometry(0.008, 16).rotateX(-Math.PI / 2), propria('spia-ponte', () => ({ color: '#4d8dff', emissive: '#4d8dff', emissiveIntensity: 1.2 })))
    spia.position.set(0, 0.0325, 0.035); g.add(spia)
    return g
  },
  sensore() {
    const g = new THREE.Group()
    morbida(g, 'laccato:#fbfbfa', 0.026, 0.09, 0.0135, 0, -0.045, 0.007, 0.004); morbida(g, 'laccato:#fbfbfa', 0.014, 0.031, 0.0065, 0.026, -0.01, 0.0035, 0.002)
    return g
  },
}
