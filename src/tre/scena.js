import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { materiale, stendi } from './materiali.js'
import { MOBILI } from './mobili.js'
import { creaResa } from './resa.js'
import { disponi } from './segni.js'
import { creaStruttura } from './struttura.js'

const BASSO = 0.92, INTERNO = 1.15, GIRO = Math.PI * 2, PH = 0.74
const fermo = matchMedia('(prefers-reduced-motion: reduce)').matches
const alDito = matchMedia('(pointer: coarse)').matches
const FORME = { scatola: THREE.BoxGeometry, tonda: RoundedBoxGeometry, cilindro: THREE.CylinderGeometry, sfera: THREE.SphereGeometry, ico: THREE.IcosahedronGeometry }
const stringi = (v, a, b) => Math.min(b, Math.max(a, v))

const lastraTonda = (l, h, p, r) => { // rettangolo con gli angoli tondi, spesso p
  const f = new THREE.Shape(), x = l / 2, y = h / 2, b = p * 0.25
  f.moveTo(-x + r, -y); f.lineTo(x - r, -y); f.quadraticCurveTo(x, -y, x, -y + r); f.lineTo(x, y - r); f.quadraticCurveTo(x, y, x - r, y); f.lineTo(-x + r, y); f.quadraticCurveTo(-x, y, -x, y - r); f.lineTo(-x, -y + r); f.quadraticCurveTo(-x, -y, -x + r, -y)
  return new THREE.ExtrudeGeometry(f, { depth: p - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 2, curveSegments: 6 }).translate(0, 0, b - p / 2)
}

export function creaScena(tela, pianta, { proietta, tocca, zoomato = () => {} }) {
  const { W, D, H, locali: LOCALI, punti: PUNTI } = pianta
  const renderer = new THREE.WebGLRenderer({ canvas: tela, alpha: true, powerPreference: 'high-performance' })
  renderer.autoClear = false
  renderer.setClearColor(0x000000, 0)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.toneMappingExposure = 0.95

  const scena = new THREE.Scene(), camera = new THREE.PerspectiveCamera(26, 1, 0.5, 90)
  const forno = new THREE.PMREMGenerator(renderer), stanzaLuce = new RoomEnvironment()
  const riflessi = forno.fromScene(stanzaLuce, 0.03)
  scena.environment = riflessi.texture; scena.environmentIntensity = 0.1
  stanzaLuce.dispose(); forno.dispose()

  // luci
  const ambiente = new THREE.HemisphereLight('#fff8ef', '#b39a84', 1.5), raggio = Math.hypot(W, D) / 2 + 0.6
  const direzionale = (colore, lato) => {
    const l = new THREE.DirectionalLight(colore, 1)
    l.castShadow = true
    l.shadow.mapSize.set(lato, lato)
    Object.assign(l.shadow.camera, { left: -raggio, right: raggio, top: raggio, bottom: -raggio, near: 6, far: 26 })
    l.shadow.autoUpdate = false
    l.shadow.bias = -0.0006; l.shadow.normalBias = 0.018
    l.target.position.set(W / 2, 0, D / 2)
    scena.add(l, l.target)
    return l
  }
  const sole = direzionale('#fff1dd', 2048), cielo = direzionale('#fff9f1', alDito ? 1024 : 1536)
  const lampione = new THREE.PointLight('#ffb765', 0, 5, 1.6)
  lampione.castShadow = true; lampione.shadow.mapSize.set(512, 512); lampione.shadow.autoUpdate = false; lampione.shadow.bias = -0.004; lampione.shadow.camera.near = 0.12
  scena.add(ambiente, lampione)

  const struttura = creaStruttura(scena, pianta, { basso: BASSO, interno: INTERNO })
  const { gruppi, pavimenti, tapparelle } = struttura

  // Gli arredi fermi si fondono per materiale: pochi oggetti da disegnare, telefono leggero.
  const cesti = new Map()
  const posa = (radice, muro) => {
    radice.updateMatrixWorld(true)
    radice.traverse((o) => {
      if (!o.isMesh) return
      const m = o.material, k = m.uuid + '|' + (muro ?? ''), intera = o.geometry.clone(), geo = intera.index ? intera.toNonIndexed() : intera
      if (m.userData.passo) stendi(geo, m.userData.passo)
      for (const n of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(n)) geo.deleteAttribute(n)
      if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2))
      geo.applyMatrix4(o.matrixWorld)
      if (!cesti.has(k)) cesti.set(k, { m, muro, lista: [] })
      cesti.get(k).lista.push(geo)
    })
  }
  const maglia = (geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); return o }
  for (const [x0, z0, x1, z1] of pianta.basi ?? [[0, 0, W, D]]) posa(maglia(new RoundedBoxGeometry(x1 - x0 + 0.72, 0.16, z1 - z0 + 0.72, 3, 0.05), materiale('basamento'), (x0 + x1) / 2, -0.081, (z0 + z1) / 2))
  for (const [tipo, a, m, pos, sz, , muro] of pianta.arredi) { const o = maglia(new FORME[tipo](...a), materiale(m), ...pos); o.scale.z = sz; posa(o, muro) }
  for (const { tipo, pos: [x, z], y = 0, gira = 0, muro, ...aspetto } of pianta.mobili ?? []) {
    if (!MOBILI[tipo]) continue
    const o = MOBILI[tipo](aspetto)
    o.position.set(x, y, z); o.rotation.y = gira
    posa(o, muro)
  }

  // clima, con il getto d'aria
  const climi = {}
  const tela1 = document.createElement('canvas'); tela1.width = 64; tela1.height = 1 // il soffio nasce e svanisce
  const t1 = tela1.getContext('2d'), g1 = t1.createLinearGradient(0, 0, 64, 0)
  g1.addColorStop(0, '#fff0'); g1.addColorStop(0.15, '#ffff'); g1.addColorStop(1, '#fff0'); t1.fillStyle = g1; t1.fillRect(0, 0, 64, 1)
  const sfuma = new THREE.CanvasTexture(tela1)
  for (const [id, p] of Object.entries(PUNTI)) if (p.clima) {
    // split a parete: profilo vero di fianco, pannello liscio staccato in alto, bocca d'aria con aletta che si apre
    const [cx, cy, cz] = p.pos, l = p.largo ?? 0.8, corpo = new THREE.Group(), bianco = materiale('laccato:#fbfbf9'), buio = materiale('#6f7173/0.7')
    const lungo = (punti, da, a, m, b = 0.003) => { // profilo [profondita', altezza] tirato lungo il muro
      const f = new THREE.Shape(); punti.forEach(([x, y, qx, qy], n) => (n === 0 ? f.moveTo(x, y) : qx == null ? f.lineTo(x, y) : f.quadraticCurveTo(qx, qy, x, y)))
      const g = new THREE.ExtrudeGeometry(f, { depth: a - da - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 3, curveSegments: 10 })
      corpo.add(maglia(toCreasedNormals(g, 0.6), m, 0, 0, da + b))
    }
    const fianco = [[0.002, -0.14], [0.002, 0.14], [0.15, 0.14], [0.188, 0.112, 0.183, 0.14], [0.188, -0.06], [0.118, -0.14, 0.18, -0.115]]
    const m2 = l / 2, bocca = m2 - 0.075
    lungo(fianco, -m2, -bocca, bianco, 0.007); lungo(fianco, bocca, m2, bianco, 0.007)
    lungo([[0.002, -0.14], [0.002, 0.14], [0.15, 0.14], [0.188, 0.112, 0.183, 0.14], [0.188, -0.062], [0.12, -0.07], [0.082, -0.1], [0.078, -0.14]], -bocca - 0.012, bocca + 0.012, bianco, 0.001)
    lungo([[0.184, 0.112], [0.1955, 0.108], [0.1965, -0.05], [0.19, -0.066, 0.1955, -0.063], [0.184, -0.066]], -m2 + 0.001, m2 - 0.001, bianco, 0.003)
    corpo.add(maglia(new THREE.BoxGeometry(0.003, 0.0025, 0.07), materiale('#9a9c9e/0.4'), 0.1885, -0.071, -m2 + 0.04)) // profilo cromato a destra
    corpo.add(maglia(new THREE.BoxGeometry(0.004, 0.052, bocca * 2), buio, 0.084, -0.112))
    for (let n = -3; n <= 3; n++) corpo.add(maglia(new THREE.BoxGeometry(0.03, 0.04, n ? 0.002 : 0.012), n ? materiale('#c9cbcc/0.6') : bianco, 0.1, -0.106, (n * bocca) / 3.6))
    corpo.position.set(0, cy, cz)
    posa(corpo, p.muro)
    const aletta = new THREE.Group(), pala = maglia(new RoundedBoxGeometry(0.106, 0.006, bocca * 2 - 0.006, 2, 0.0028), bianco, 0.053, 0)
    pala.castShadow = pala.receiveShadow = true
    aletta.add(pala); aletta.position.set(0.084, cy - 0.138, cz); scena.add(aletta)
    if (p.muro != null) gruppi[p.muro].legati.push(aletta)
    const led = maglia(new THREE.BoxGeometry(0.0015, 0.004, 0.03), new THREE.MeshBasicMaterial({ color: '#e6e6e3' }), 0.197, cy - 0.038, cz - l * 0.4)
    scena.add(led)
    if (p.muro != null) gruppi[p.muro].legati.push(led)
    const aria = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: '#ff9a55', transparent: true, opacity: 0.8, depthWrite: false, map: sfuma })
    for (const dz of [-0.36, -0.18, 0, 0.18, 0.36]) aria.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.21, -0.145], [0.5, -0.3], [0.85, -0.47], [1.2, -0.78]].map(([x, y]) => new THREE.Vector3(x, cy + y, cz + dz * l))), 28, 0.0065, 6), m))
    aria.visible = false
    scena.add(aria)
    climi[id] = { led, aria, m, v: 0, a: 0, posa() { aletta.rotation.z = 0.79 - this.v * 0.97 } }
  }

  // lampade
  const lampade = {}
  for (const [id, p] of Object.entries(PUNTI)) if (p.lampada) {
    const [x, y, z] = p.pos, m = new THREE.MeshStandardMaterial({ color: '#f7f2e9', emissive: '#ffc274', emissiveIntensity: 0, roughness: 0.35 })
    const lastra = p.forma === 'applique'
    if (p.forma === 'piantana' || lastra) m.emissive.set('#ffe9cc').multiplyScalar(2) // vetro opalino: acceso e' il punto piu' chiaro
    const palla = maglia(lastra ? lastraTonda(0.112, 0.29, 0.008, 0.008) : p.forma === 'faretto' ? new THREE.CylinderGeometry(0.05, 0.05, 0.02, 24) : new THREE.SphereGeometry({ piantana: 0.0675, lampadina: 0.045 }[p.forma] ?? (!p.forma || p.forma === 'plafoniera' ? 0.13 : 0.02), 36, 24), m, x, y, z)
    if (lastra) palla.rotation.y = p.gira ?? 0
    scena.add(palla)
    if (!p.forma) posa(maglia(new THREE.CylinderGeometry(0.006, 0.006, 0.42, 8), materiale('ferro'), x, y + 0.33, z))
    const luce = new THREE.PointLight('#ffcd96', 0, p.raggio, 1.6)
    luce.position.set(x, y - (p.forma === 'faretto' ? 0.06 : 0), z)
    if (lastra) luce.position.add(new THREE.Vector3(Math.sin(p.gira ?? 0), 0, Math.cos(p.gira ?? 0)).multiplyScalar(0.07))
    scena.add(luce)
    lampade[id] = { m, luce, forza: p.forza ?? 15, v: 0, a: 0 }
  }
  for (const { m, muro, lista } of cesti.values()) {
    const o = maglia(mergeGeometries(lista), m)
    o.castShadow = !m.transparent; o.receiveShadow = true
    scena.add(o)
    if (muro != null && gruppi[muro]) gruppi[muro].legati.push(o)
  }
  // i riflessi servono a metalli, vetri e ceramiche; sugli altri materiali appiattirebbero le ombre
  scena.traverse(({ material: m }) => { if (m?.isMeshStandardMaterial && (m.metalness > 0.5 || m.roughness < 0.2)) { m.envMap = riflessi.texture; m.envMapIntensity = m.metalness > 0.5 ? 1 : 0.55 } })
  gruppi.forEach(struttura.altezza)

  const resa = creaResa(renderer, scena, camera, { sole, cielo, ambiente, lampione, lampade: Object.values(lampade) }, { W, D })
  const POSE = alDito ? 40 : 56

  // ---- inquadratura: la distanza si calcola perche' la stanza stia sempre tutta dentro lo schermo
  let larg = 1, alt = 1, dentro = null, libera = false, girata = false
  const tan = Math.tan((camera.fov * Math.PI) / 360)
  const adatta = (stanza, th, ph) => {
    const pav = stanza ? LOCALI[stanza].pavimenti : pianta.basi ?? [[0, 0, W, D]], alta = stanza ? 2 : H, m = stanza ? 0.05 : 0.3
    const punti = pav.flatMap(([a, b, c, d]) => [[a - m, b - m], [a - m, d + m], [c + m, b - m], [c + m, d + m]].flatMap(([x, z]) => [new THREE.Vector3(x, 0, z), new THREE.Vector3(x, alta, z)]))
    const o = new THREE.Vector3(Math.sin(ph) * Math.sin(th), Math.cos(ph), Math.sin(ph) * Math.cos(th)), r = new THREE.Vector3(Math.cos(th), 0, -Math.sin(th)), u = o.clone().cross(r)
    const c = new THREE.Box3().setFromPoints(punti).getCenter(new THREE.Vector3()), tx = tan * (larg / alt) * 0.95, ty = tan * 0.93, q = new THREE.Vector3()
    let d = 1
    for (let giro = 0; giro < 5; giro++) {
      d = 0
      const v = punti.map((p) => { q.copy(p).sub(c); const k = [q.dot(r), q.dot(u), -q.dot(o)]; d = Math.max(d, Math.abs(k[0]) / tx - k[2], Math.abs(k[1]) / ty - k[2]); return k })
      const xs = v.map((k) => k[0] / (d + k[2])), ys = v.map((k) => k[1] / (d + k[2]))
      if (giro < 4) c.addScaledVector(r, ((Math.max(...xs) + Math.min(...xs)) / 2) * d).addScaledVector(u, ((Math.max(...ys) + Math.min(...ys)) / 2) * d)
    }
    return { x: c.x, y: c.y, z: c.z, d }
  }
  const vista = { x: W / 2, y: 0.6, z: D / 2, d: 20, th: 0.62, ph: PH, zoom: 1, px: 0, pz: 0 }, meta = { ...vista }
  const rifai = () => Object.assign(meta, adatta(dentro, meta.th, meta.ph))
  const inquadra = (stanza) => {
    const l = LOCALI[stanza]
    dentro = l ? stanza : null
    girata = false
    meta.ph = l?.ph ?? PH; meta.zoom = 1; meta.px = meta.pz = 0
    // la casa intera sceglie da sola l'angolo che riempie meglio lo schermo
    const th = l ? l.th ?? 0.62 : [0.3, 0.45, 0.62, 0.8, 0.95, 1.1].map((t) => [adatta(null, t, PH).d, t]).sort((a, b) => a[0] - b[0])[0][1]
    meta.th = th + Math.round((meta.th - th) / GIRO) * GIRO
    rifai(); zoomato(false); avvia()
  }
  const zooma = (z, sx = 0, sy = 0) => { // sx, sy = punto fermo, in pixel dal centro
    const prima = meta.zoom, dopo = stringi(z, 1, 5)
    const k = (2 * meta.d * tan / alt) * (1 / prima - 1 / dopo)
    sposta(-sx * k, -sy * k)
    meta.zoom = dopo
    if (dopo === 1) meta.px = meta.pz = 0
    zoomato(dopo > 1.02); avvia()
  }
  const sposta = (dx, dy) => { // metri lungo lo schermo
    const c = Math.cos(meta.th), s = Math.sin(meta.th), k = dy / Math.max(0.35, Math.cos(meta.ph))
    meta.px = stringi(meta.px - dx * c - k * s, -W * 0.7, W * 0.7); meta.pz = stringi(meta.pz + dx * s - k * c, -D * 0.7, D * 0.7)
  }

  // ---- disegno
  const v3 = new THREE.Vector3()
  let usati = new Set(), raf = 0, vivo = true, primo = true, prima = 0, fatte = 0, inVista = true, lento = 0, resaMossa = 1
  const verso = (o, k, a, passo) => { const d = a - o[k]; if (Math.abs(d) < 0.0015) { o[k] = a; return false } o[k] += d * passo; return true }
  // ingombro di ogni oggetto comandato (e di cio' che e' bello lasciare in vista), con il muro che lo regge
  const vicino = (x, z) => (pianta.mobili ?? []).find((m) => m.tipo === 'sensore' && Math.hypot(m.pos[0] - x, m.pos[1] - z) < 0.3)?.muro
  const muroDi = (f) => gruppi.findIndex((m) => m.verso && m.asse === f.asse && f.pos > m.pos - 0.01 && f.pos < m.pos + m.sp + 0.01)
  const finestra = (f) => { const [a, b] = f.asse === 'x' ? [[f.da, f.pos], [f.a, f.pos]] : [[f.pos, f.da], [f.pos, f.a]]; return { min: [a[0], f.y0, a[1]], max: [b[0], f.y1, b[1]], muro: f.muro ?? muroDi(f) } }
  const intorno = ([x, y, z], [a, b, c], muro) => ({ min: [x - a, y - b, z - c], max: [x + a, y + b, z + c], muro })
  const ingombri = Object.entries(PUNTI).map(([id, p]) => {
    const f = pianta.finestre.find((q) => q.tapparella === id)
    if (f) return [id, finestra(f)]
    if (p.tv) return [id, intorno(p.pos, [0.62, 0.36, 0.05], p.muro)]
    if (p.clima) return [id, intorno([0.1, p.pos[1], p.pos[2]], [0.1, 0.16, (p.largo ?? 0.8) / 2], p.muro)]
    const l = p.lampada ? { piantana: 0.08, faretto: 0.07, applique: 0.13, lampadina: 0.23, plafoniera: 0.2 }[p.forma] ?? 0.14 : 0.06
    return [id, intorno(p.pos, [l, l, l], p.muro ?? vicino(p.pos[0], p.pos[2]))]
  })
  const belli = [...pianta.finestre.map(finestra), ...(pianta.mobili ?? []).flatMap((m) => {
    if (m.tipo === 'tv') return [intorno([m.pos[0], m.y, m.pos[1]], [0.6, 0.35, 0.04], m.muro)]
    if (m.tipo === 'orologio') return [intorno([m.pos[0], m.y, m.pos[1]], [0.04, 0.16, 0.16], m.muro)]
    if (['wc', 'bidet', 'lavabo', 'specchio', 'cassetta', 'lavatrice', 'sedia', 'robot'].includes(m.tipo)) return [intorno([m.pos[0], (m.y ?? 0) + 0.3, m.pos[1]], [0.24, 0.3, 0.24], m.muro)]
    return []
  })]
  const riquadro = ({ min, max, muro }) => { // sullo schermo, tenendo conto del muro tagliato
    const cima = gruppi[muro]?.h ?? H, r = [1e9, 1e9, -1e9, -1e9]
    for (let i = 0; i < 8; i++) {
      v3.set((i & 1 ? max : min)[0], Math.min(cima, (i & 2 ? max : min)[1]), (i & 4 ? max : min)[2]).project(camera)
      const x = ((v3.x + 1) / 2) * larg, y = ((1 - v3.y) / 2) * alt
      r[0] = Math.min(r[0], x); r[1] = Math.min(r[1], y); r[2] = Math.max(r[2], x); r[3] = Math.max(r[3], y)
    }
    return r
  }
  let posti = new Map(), scivola = false
  const segna = (passo) => {
    const raggio = innerWidth <= 560 ? 17 : 20, tutti = ingombri.map(([id, q]) => ({ id, r: riquadro(q) })), oggetti = tutti.filter((o) => usati.has(o.id))
    const pulsanti = [larg - (vista.zoom > 1.02 ? 290 : 170), alt - 62, larg, alt]
    const nuovi = disponi(oggetti, { larg, alt, raggio, vietati: [...oggetti.map((o) => o.r), pulsanti], deboli: [...tutti.filter((o) => !usati.has(o.id)).map((o) => o.r), ...belli.map(riquadro)], prima: posti })
    scivola = false
    for (const { id, r } of oggetti) {
      const n = nuovi.get(id), v = posti.get(id), dx = n.x - n.cx, dy = n.y - n.cy
      n.dx = v ? v.dx + (dx - v.dx) * passo : dx; n.dy = v ? v.dy + (dy - v.dy) * passo : dy
      if (Math.hypot(n.dx - dx, n.dy - dy) < 0.4) { n.dx = dx; n.dy = dy } else scivola = true
      const x = n.cx + n.dx, y = n.cy + n.dy, m = 4
      // il filo arriva al bordo dell'oggetto; sui piu' piccoli appena accanto
      let tx = stringi(x, r[0] - m, r[2] + m) - x, ty = stringi(y, r[1] - m, r[3] + m) - y
      if (PUNTI[id].lampada) { // le lampade sono tonde: il filo punta al centro
        const d = Math.hypot(n.dx, n.dy) || 1, k = Math.max(0, d - Math.min(r[2] - r[0], r[3] - r[1]) * 0.42 - m) / d
        tx = -n.dx * k; ty = -n.dy * k
      }
      proietta(id, x, y, Math.atan2(ty, tx), Math.max(0, Math.hypot(tx, ty) - raggio))
    }
    posti = nuovi
  }
  function quadro(ora) {
    raf = 0
    if (!vivo || !inVista || larg < 2) return
    const dt = Math.min(0.05, prima ? (ora - prima) / 1000 : 0.016), passo = fermo || primo ? 1 : 1 - Math.exp(-7.5 * dt)
    let muove = primo
    for (const k of Object.keys(vista)) muove = verso(vista, k, meta[k], passo) || muove
    for (const g of gruppi) {
      // un muro interno resta basso, ma si alza quando si guarda la stanza di cui e' lo sfondo
      const lato = g.verso ?? (g.mostra?.stanza === dentro ? g.mostra.verso : null)
      const h = !lato || Math.sin(vista.th) * lato[0] + Math.cos(vista.th) * lato[1] > 0.12 ? g.minimo : H
      if (g.h !== h) { muove = verso(g, 'h', h, passo) || muove; struttura.altezza(g); for (const t of Object.values(tapparelle)) t.posa() }
    }
    for (const l of Object.values(lampade)) if (l.v !== l.a) { muove = verso(l, 'v', l.a, passo) || muove; l.m.emissiveIntensity = l.v * 2.2 }
    for (const t of Object.values(tapparelle)) if (t.v !== t.a || primo) { muove = verso(t, 'v', t.a, passo * 0.45) || muove; t.posa() }

    for (const t of Object.values(climi)) if (t.v !== t.a || primo) { muove = verso(t, 'v', t.a, passo * 0.6) || muove; t.posa() }

    if (muove || !fatte) {
      const d = vista.d / vista.zoom, x = vista.x + vista.px, z = vista.z + vista.pz
      camera.position.set(x + d * Math.sin(vista.ph) * Math.sin(vista.th), vista.y + d * Math.cos(vista.ph), z + d * Math.sin(vista.ph) * Math.cos(vista.th))
      camera.lookAt(x, vista.y, z)
      camera.updateMatrixWorld()
      // se il telefono fatica, in movimento si disegna con meno punti
      if (muove && prima && !primo) { lento = lento * 0.85 + (ora - prima) * 0.15; if (lento > 27 && resaMossa > 0.5) { resaMossa *= 0.8; lento = 18 } }
      const s = muove && !primo ? resaMossa : 1
      if (resa.scala !== s) resa.scala = s
      resa.veloce(vista.th)
      segna(passo)
      fatte = muove ? 0 : 1
      primo = false
      prima = ora
      return riprendi()
    }
    if (resa.fine && fatte <= POSE) {
      const t = performance.now()
      do resa.affina(fatte++ - 1, POSE); while (fatte <= POSE && performance.now() - t < 5)
      prima = 0
      tela.dataset.pose = fatte > POSE ? 'finita' : fatte
      riprendi()
    }
    if (scivola) { segna(passo); riprendi() }
  }
  const riprendi = () => { if (!raf && vivo && inVista) raf = requestAnimationFrame(quadro) }
  const avvia = () => { fatte = 0; if (!raf) prima = 0; riprendi() }

  const misura = new ResizeObserver(() => {
    larg = tela.clientWidth; alt = tela.clientHeight
    if (!larg || !alt) return
    const densita = Math.min(devicePixelRatio, 2.25, Math.sqrt(3.4e6 / (larg * alt)))
    renderer.setPixelRatio(densita)
    renderer.setSize(larg, alt, false)
    resa.misura(tela.width, tela.height)
    camera.aspect = larg / alt
    camera.updateProjectionMatrix()
    if (meta.zoom === 1 && !girata) inquadra(dentro); else rifai()
    if (!primo) for (const k of ['x', 'y', 'z', 'd']) vista[k] = meta[k]
    avvia()
  })
  misura.observe(tela)
  const occhio = new IntersectionObserver(([e]) => { inVista = e.isIntersecting; if (inVista) avvia() })
  occhio.observe(tela)

  // ---- gesti: un dito gira, due dita ingrandiscono e spostano, un tocco sul pavimento entra nella stanza
  const dita = new Map()
  let gesto = null
  const centro = () => { const [a, b] = [...dita.values()], r = tela.getBoundingClientRect(); return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2 - r.left - larg / 2, y: (a.y + b.y) / 2 - r.top - alt / 2 } }
  const metri = () => (2 * meta.d * tan) / alt / meta.zoom
  const giu = (e) => {
    dita.set(e.pointerId, { x: e.clientX, y: e.clientY })
    try { tela.setPointerCapture(e.pointerId) } catch { /* gia' rilasciato */ }
    gesto = dita.size === 2 ? { due: centro(), zoom: meta.zoom } : { x: e.clientX, y: e.clientY, th: meta.th, ph: meta.ph, t: e.timeStamp, vel: 0, mosso: dita.size > 1 || !!gesto?.due }
  }
  const muovi = (e) => {
    if (!dita.has(e.pointerId) || !gesto) return
    dita.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (gesto.due) {
      if (dita.size < 2) return
      const c = centro()
      sposta((c.x - gesto.due.x) * metri(), (c.y - gesto.due.y) * metri())
      zooma(meta.zoom * (c.d / gesto.due.d), c.x, c.y)
      gesto.due = c
      return
    }
    const dx = e.clientX - gesto.x, dy = e.clientY - gesto.y
    if (!gesto.mosso && Math.hypot(dx, dy) < 6) return
    gesto.mosso = girata = true
    const th = gesto.th - dx * (alDito ? 0.0095 : 0.007)
    gesto.vel = (th - meta.th) / Math.max(1, e.timeStamp - gesto.t); gesto.t = e.timeStamp
    meta.th = th
    if (e.pointerType === 'mouse' || libera) meta.ph = stringi(gesto.ph - dy * 0.005, 0.08, 1.2)
    rifai(); avvia()
  }
  const su = (e) => {
    if (!dita.delete(e.pointerId) || !gesto) return
    if (dita.size) return
    if (!gesto.due && gesto.mosso && !fermo && e.timeStamp - gesto.t < 60) { meta.th += stringi(gesto.vel * 160, -0.6, 0.6); rifai(); avvia() }
    if (!gesto.due && !gesto.mosso && e.type === 'pointerup') {
      const r = tela.getBoundingClientRect(), raggi = new THREE.Raycaster()
      raggi.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera)
      const colpo = raggi.intersectObjects(pavimenti)[0]
      if (colpo && meta.zoom < 1.02) tocca(colpo.object.userData.stanza)
    }
    gesto = null
  }
  const dueDita = (e) => { if (e.touches.length > 1 && e.cancelable) e.preventDefault() }
  const rotella = (e) => { if (!libera && !e.ctrlKey && !e.metaKey) return; e.preventDefault(); const r = tela.getBoundingClientRect(); zooma(meta.zoom * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)), e.clientX - r.left - larg / 2, e.clientY - r.top - alt / 2) }
  const persa = (e) => e.preventDefault()
  const eventi = [['pointerdown', giu], ['pointermove', muovi], ['pointerup', su], ['pointercancel', su], ['touchstart', dueDita], ['touchmove', dueDita], ['wheel', rotella], ['webglcontextlost', persa], ['webglcontextrestored', () => avvia()]]
  for (const [n, f] of eventi) tela.addEventListener(n, f, { passive: false })

  return {
    inquadra,
    ruota: (d) => { girata = true; meta.th += d; rifai(); avvia() },
    libera: (si) => { libera = si },
    aggiorna(dispositivi, visibili = dispositivi.map((d) => d.punto)) {
      usati = new Set(visibili)
      for (const [id, l] of Object.entries(lampade)) { const x = dispositivi.find((d) => d.punto === id); l.a = x?.stato.on ? 0.25 + (x.stato.lum / 100) * 0.75 : 0 }
      for (const [id, t] of Object.entries(tapparelle)) { const x = dispositivi.find((d) => d.punto === id); t.a = x ? x.stato.pos / 100 : 1 }
      for (const [id, t] of Object.entries(climi)) {
        const k = dispositivi.find((d) => d.punto === id)?.stato, tinta = k?.modo === 'Freddo' ? '#6fc3ff' : k?.modo === 'Auto' ? '#6fe0c8' : '#ff9a55'
        t.aria.visible = !!k?.on; t.a = k?.on ? 1 : 0
        t.m.color.set(tinta)
        t.led.material.color.set(k?.on ? tinta : '#e6e6e3')
      }
      avvia()
    },
    distruggi() {
      vivo = false
      cancelAnimationFrame(raf)
      misura.disconnect(); occhio.disconnect()
      for (const [n, f] of eventi) tela.removeEventListener(n, f)
      scena.traverse((o) => { o.geometry?.dispose(); for (const m of [o.material].flat()) { m?.map?.dispose(); m?.bumpMap?.dispose(); m?.dispose?.() } })
      resa.distruggi(); riflessi.dispose()
      renderer.dispose()
    },
  }
}
