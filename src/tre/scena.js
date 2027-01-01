import * as THREE from 'three'
import { fascio } from './fascio.js'
import { area, contorno } from './contorno.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { materiale, stendi } from './materiali.js'
import { MOBILI, teste4 } from './mobili.js'
import { bordo, disponi } from './segni.js'
import { bagnato, creaPioggia } from './pioggia.js'
import { creaStruttura } from './struttura.js'

const BAGLIORE = 1.5 // quanto si vede una lampada accesa sopra la luce del giorno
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

// colore e forza del sole, colore e forza della luce diffusa
const LUCI = {
  giorno: ['#fff1dd', 1.7, '#fff8ef', 1.5], alba: ['#ffd3b4', 1.7, '#fff1ea', 1.55], tramonto: ['#ffbd84', 1.8, '#ffeede', 1.5],
  coperto: ['#f1f3f6', 1.25, '#f3f6fa', 1.8], notte: ['#dbe2ff', 1.35, '#e9ecff', 1.55],
}

export function creaScena(tela, pianta, { proietta, tocca, velo, armadio = () => {}, zoomato = () => {}, apparsa = () => {}, persa = () => {} }) {
  const { W, D, H, locali: LOCALI, punti: PUNTI } = pianta
  const renderer = new THREE.WebGLRenderer({ canvas: tela, alpha: true, antialias: true, powerPreference: 'high-performance' })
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

  // luce del giorno: niente ombre, cosi' girare la casa costa poco. Le ombre le fanno solo le lampade accese.
  const ambiente = new THREE.HemisphereLight('#fff8ef', '#b39a84', 1.5), sole = new THREE.DirectionalLight('#fff1dd', 1.7), cielo = new THREE.DirectionalLight('#fff9f1', 0.8)
  for (const l of [sole, cielo]) { l.target.position.set(W / 2, 0, D / 2); scena.add(l, l.target) }
  cielo.position.set(W / 2, 16, D / 2)
  scena.add(ambiente)

  const struttura = creaStruttura(scena, pianta, { basso: BASSO, interno: INTERNO })
  const { gruppi, pavimenti, tapparelle, ante } = struttura

  // Gli arredi fermi si fondono per materiale: pochi oggetti da disegnare, telefono leggero.
  const cesti = new Map()
  const posa = (radice, muro, ombra = true) => {
    radice.updateMatrixWorld(true)
    radice.traverse((o) => {
      if (!o.isMesh) return
      const m = o.material, k = m.uuid + '|' + (muro ?? '') + '|' + ombra, intera = o.geometry.clone(), geo = intera.index ? intera.toNonIndexed() : intera
      if (m.userData.passo) stendi(geo, m.userData.passo)
      for (const n of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(n)) geo.deleteAttribute(n)
      if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2))
      geo.applyMatrix4(o.matrixWorld)
      if (!cesti.has(k)) cesti.set(k, { m, muro, ombra, lista: [] })
      cesti.get(k).lista.push(geo)
    })
  }
  const maglia = (geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); return o }
  // basamento in un pezzo solo, a filo dei muri di casa e del balcone
  const impronte = [
    ...(pianta.basi ?? [[0, 0, W, D]]), ...(pianta.balcone?.pavimenti ?? []),
    ...(pianta.muri ?? []).map((m) => (m.asse === 'x' ? [m.da, m.pos, m.a, m.pos + m.sp] : [m.pos, m.da, m.pos + m.sp, m.a])),
  ]
  const giri = contorno(impronte), forma = (g, Tipo) => new Tipo(g.map(([x, z]) => new THREE.Vector2(x, -z)))
  const sagome = giri.filter((g) => area(g) > 0).map((g) => forma(g, THREE.Shape))
  if (sagome[0]) sagome[0].holes = giri.filter((g) => area(g) < 0).map((g) => forma(g, THREE.Path))
  const b = 0.012
  posa(maglia(new THREE.ExtrudeGeometry(sagome, { depth: 0.158 - 2 * b, bevelThickness: b, bevelSize: b, bevelSegments: 2 }).rotateX(-Math.PI / 2), materiale('basamento'), 0, -0.16 + b, 0))
  // balcone esterno: piastrelle e ringhiera
  const balcone = pianta.balcone
  if (balcone) {
    for (const [x0, z0, x1, z1] of balcone.pavimenti) {
      posa(maglia(new THREE.BoxGeometry(x1 - x0, 0.02, z1 - z0), materiale('gres'), (x0 + x1) / 2, -0.01, (z0 + z1) / 2))
    }
    // parapetto in muratura: pilastri pieni e, in mezzo, tratti ribassati con mensola e corrimano scuro
    const ferro = materiale('laccato:#3b3835'), cemento = materiale('#a29d94/0.85'), bianco = materiale('intonaco'), telaio = materiale('laccato:#2e3032')
    // un tratto da a a b: pezzo(da, a, y0, y1, spessore, materiale, scostamento verso casa)
    const lungo = ([[ax, az], [bx, bz]]) => {
      const l = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / l, uz = (bz - az) / l, dentro = -uz * (W / 2 - ax) + ux * (D / 2 - az) > 0 ? 1 : -1
      const pezzo = (s0, s1, y0, y1, sp, m, fuori = 0) => {
        const s = (s0 + s1) / 2, o = maglia(new THREE.BoxGeometry(s1 - s0, y1 - y0, sp), m, ax + ux * s - uz * dentro * fuori, (y0 + y1) / 2, az + uz * s + ux * dentro * fuori)
        o.rotation.y = Math.atan2(-uz, ux); posa(o)
      }
      return { l, pezzo }
    }
    for (const tratto of balcone.ringhiera) {
      const { l, pezzo } = lungo(tratto), n = Math.max(0, Math.floor((l - 0.35) / 1.5)), vano = 1.1, pieno = (l - n * vano) / (n + 1)
      for (let i = 0; i <= n; i++) {
        const q = i * (pieno + vano)
        pezzo(q, q + pieno, 0, 0.96, 0.14, bianco); pezzo(q - 0.01, q + pieno + 0.01, 0.96, 1.01, 0.2, cemento)
        if (i === n) break
        const v = q + pieno
        pezzo(v, v + vano, 0, 0.66, 0.14, bianco); pezzo(v, v + vano, 0.62, 0.66, 0.2, cemento, 0.15) // mensola per i vasi
        pezzo(v, v + vano, 0.92, 0.95, 0.09, ferro)
      }
    }
    // divisorio con il vicino: muretto e due vetri satinati nel telaio scuro
    for (const tratto of balcone.divisori ?? []) {
      const { l, pezzo } = lungo(tratto)
      pezzo(0, l, 0, 0.96, 0.14, bianco)
      pezzo(0.02, l - 0.02, 1, 1.66, 0.012, materiale('#c9d2d4/0.55'))
      for (const y of [0.96, 1.66]) pezzo(0, l, y, y + 0.05, 0.05, telaio)
      for (const q of [0, l / 2 - 0.02, l - 0.04]) pezzo(q, q + 0.04, 0.96, 1.71, 0.05, telaio)
    }
  }
  for (const [tipo, a, m, pos, sz, , muro] of pianta.arredi) { const o = maglia(new FORME[tipo](...a), materiale(m), ...pos); o.scale.z = sz; posa(o, muro) }
  let guardaroba = null, schermoTv = null
  for (const { tipo, pos: [x, z], y = 0, gira = 0, muro, ...aspetto } of pianta.mobili ?? []) {
    if (!MOBILI[tipo] || tipo === 'sirena' || tipo === 'centralina' || tipo === 'termometro' || tipo === 'contatore' || tipo === 'alexa') continue
    const o = MOBILI[tipo](aspetto)
    o.position.set(x, y, z); o.rotation.y = gira
    if (tipo === 'tv') schermoTv = o.userData.schermo
    if (tipo === 'armadio' && !guardaroba) { // le ante restano oggetti a parte, per poterle aprire
      const radice = new THREE.Group(), { ante, vano } = o.userData
      radice.position.copy(o.position); radice.rotation.y = gira
      o.remove(...ante); radice.add(...ante); scena.add(radice)
      radice.traverse((q) => { if (q.isMesh) q.receiveShadow = true })
      radice.updateMatrixWorld(true)
      const stanza = Object.keys(LOCALI).find((k) => LOCALI[k].pavimenti.some(([a, b, c, d]) => x >= a && x <= c && z >= b && z <= d))
      const cravatte = new THREE.Group()
      radice.add(cravatte)
      guardaroba = { radice, ante, vano, stanza, cravatte, gira, v: 0, a: 0, t: 0 }
    }
    posa(o, muro, !['lampadario', 'faretti'].includes(tipo)) // paralume e bracci righerebbero tutta la stanza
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
    pala.receiveShadow = true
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
    const barra = p.forma === 'faretti' && mergeGeometries(teste4(p.largo, p.teste).map(({ giu, punta }) => new THREE.SphereGeometry(0.031, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.45, 1).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), punta)).translate(...giu.clone().addScaledVector(punta, 0.074).toArray())))
    if (p.forma === 'piantana' || lastra || barra) m.emissive.set('#ffe9cc').multiplyScalar(2) // vetro opalino: acceso e' il punto piu' chiaro
    const palla = maglia(barra || (lastra ? lastraTonda(0.112, 0.29, 0.008, 0.008) : p.forma === 'faretto' ? new THREE.CylinderGeometry(0.05, 0.05, 0.02, 24) : new THREE.SphereGeometry({ piantana: 0.0675, lampadina: 0.045 }[p.forma] ?? (!p.forma || p.forma === 'plafoniera' ? 0.13 : 0.02), 36, 24)), m, x, y, z)
    if (lastra || barra) palla.rotation.y = p.gira ?? 0
    scena.add(palla)
    if (!p.forma) posa(maglia(new THREE.CylinderGeometry(0.006, 0.006, 0.42, 8), materiale('ferro'), x, y + 0.33, z))
    const luce = new THREE.PointLight('#ffb45e', 0, p.raggio, 1.6)
    luce.position.set(x, y - ({ faretto: 0.06, faretti: 0.3 }[p.forma] ?? 0), z)
    if (lastra) luce.position.add(new THREE.Vector3(Math.sin(p.gira ?? 0), 0, Math.cos(p.gira ?? 0)).multiplyScalar(0.07))
    if (Object.keys(lampade).length < 8) {
      luce.castShadow = true; luce.shadow.autoUpdate = false
      luce.shadow.mapSize.setScalar(alDito ? 384 : 512); luce.shadow.radius = 2.5; luce.shadow.bias = -0.004; luce.shadow.camera.near = 0.12
    }
    scena.add(luce)
    lampade[id] = { m, luce, forza: p.forza ?? 15, v: 0, a: 0, ombra: false }
  }
  for (const { m, muro, ombra, lista } of cesti.values()) {
    const o = maglia(mergeGeometries(lista), m)
    o.castShadow = ombra && !m.transparent; o.receiveShadow = true
    scena.add(o)
    if (muro != null && gruppi[muro]) gruppi[muro].legati.push(o)
  }
  // i riflessi servono a metalli, vetri e ceramiche; sugli altri materiali appiattirebbero le ombre
  scena.traverse(({ material: m }) => { if (m?.isMeshStandardMaterial && (m.metalness > 0.5 || m.roughness < 0.2)) { m.envMap = riflessi.texture; m.envMapIntensity = m.metalness > 0.5 ? 1 : 0.55 } })
  gruppi.forEach(struttura.altezza)

  scena.traverse(({ material: m }) => { if (m?.isMeshStandardMaterial) m.dithering = true })

  // Casa e mobili stanno fermi e le ombre vedono i muri interi: ogni lampada le calcola una volta sola, quando si accende.
  const provino = new THREE.WebGLRenderTarget(1, 1)
  const ombre = () => {
    const nuove = Object.values(lampade).filter((l) => l.a > 0 && !l.ombra && l.luce.castShadow)
    if (!nuove.length) return
    for (const l of nuove) l.ombra = l.luce.shadow.needsUpdate = true
    const nascosti = gruppi.flatMap((g) => g.legati).filter((o) => !o.visible)
    for (const o of nascosti) o.visible = true
    renderer.setRenderTarget(provino); renderer.render(scena, camera); renderer.setRenderTarget(null)
    for (const o of nascosti) o.visible = false
  }

  // ---- inquadratura: la distanza si calcola perche' la stanza stia sempre tutta dentro lo schermo
  let larg = 1, alt = 1, dentro = null, libera = false, girata = false
  const tan = Math.tan((camera.fov * Math.PI) / 360)
  const adatta = (stanza, th, ph) => {
    const pav = stanza ? LOCALI[stanza].pavimenti : [...(pianta.basi ?? [[0, 0, W, D]]), ...(pianta.balcone?.pavimenti ?? [])], alta = stanza ? 2 : H, m = stanza ? 0.05 : 0.3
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
  let volo = null
  const rifai = () => Object.assign(meta, adatta(dentro, meta.th, meta.ph))
  const chiudiArmadio = () => { if (guardaroba) guardaroba.a = 0 }
  const apriArmadio = () => {
    const g = guardaroba
    if (!g) return
    const { x, largo, alto, fondo } = g.vano, c = g.radice.localToWorld(new THREE.Vector3(x, alto - 0.86, fondo / 2)) // si guarda il bastone
    const d = Math.max(0.95 / tan, (largo / 2 + 0.12) / (tan * (larg / alt)))
    girata = true; g.a = 1; g.t = 0
    Object.assign(meta, { x: c.x, y: c.y, z: c.z, d, ph: 1.3, zoom: 1, px: 0, pz: 0, th: g.gira + Math.round((meta.th - g.gira) / GIRO) * GIRO })
    volo = fermo ? null : { da: { ...vista }, t: 0 }
    avvia()
  }
  const inquadra = (stanza) => {
    chiudiArmadio()
    const l = LOCALI[stanza]
    dentro = l ? stanza : null
    girata = false
    // la casa intera sceglie da sola l'angolo che riempie meglio lo schermo: in verticale si mette per il lungo e piu' dall'alto
    const ritto = alt > larg * 1.05
    meta.ph = l?.ph ?? (ritto ? 0.56 : PH); meta.zoom = 1; meta.px = meta.pz = 0
    const angoli = [0, Math.PI / 2, -Math.PI / 2].flatMap((q) => [0.3, 0.45, 0.62].map((t) => t + q))
    const th = l ? l.th ?? 0.62 : angoli.map((t) => [adatta(null, t, meta.ph).d, t]).sort((a, b) => a[0] - b[0])[0][1]
    meta.th = th + Math.round((meta.th - th) / GIRO) * GIRO
    rifai(); zoomato(false)
    volo = primo || fermo ? null : { da: { ...vista }, t: 0 }
    avvia()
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

  // ---- la zona dei sensori di movimento
  const fasci = Object.entries(PUNTI).filter(([, p]) => p.movimento).map(([id, p]) => {
    const m = (pianta.mobili ?? []).find((q) => q.tipo === 'movimento' && Math.hypot(q.pos[0] - p.pos[0], q.pos[1] - p.pos[2]) < 0.3)
    // "guarda" e' il punto a terra verso cui e' rivolto
    const gira = p.guarda ? Math.atan2(p.guarda[0] - p.pos[0], p.guarda[1] - p.pos[2]) : m?.gira ?? 0
    const f = fascio(p.pos, gira, W, D, p.raggio, p.apertura)
    f.radice.visible = false
    scena.add(f.radice)
    return { ...f, id, muro: p.muro, stanza: p.stanza, presente: false }
  })

  // ---- sirena e centralina sopra la cucina: se il muro si abbassa, restano appoggiate sul taglio
  const sopra = (pianta.mobili ?? []).filter((m) => m.tipo === 'sirena' || m.tipo === 'centralina' || m.tipo === 'termometro' || m.tipo === 'contatore' || m.tipo === 'alexa').map((m) => {
    const o = MOBILI[m.tipo](), g = gruppi[m.muro]
    o.scale.setScalar(m.tipo === 'contatore' ? 1.15 : m.tipo === 'alexa' ? 1.1 : m.tipo === 'termometro' ? 2 : m.tipo === 'sirena' ? 1.8 : 1.35) // un filo piu' grandi del vero: senno' dall'alto si perdono
    o.rotation.y = m.gira ?? 0
    scena.add(o)
    const posa = () => {
      if (m.tipo === 'contatore') { // la presa: a muro alto sta al suo posto, a muro abbassato si corica sul taglio
        const basso = g && g.h < m.y + 0.1
        o.rotation.set(basso ? -Math.PI / 2 : 0, m.gira ?? 0, 0, 'YXZ')
        o.position.set(basso && g.asse === 'z' ? g.pos + g.sp / 2 : m.pos[0], basso ? g.h : m.y, basso && g.asse === 'x' ? g.pos + g.sp / 2 : m.pos[1])
        return
      }
      const giu = g && g.h < m.y + 0.12
      if (m.tipo === 'alexa') o.scale.setScalar(giu ? 1.45 : 1.1) // sulla cappa entra di misura, sul muro abbassato si vede meglio
      const x = m.pos[0], z = m.pos[1]
      o.position.set(giu && g.asse === 'z' ? g.pos + g.sp / 2 : x, giu ? g.h : m.y, giu && g.asse === 'x' ? g.pos + g.sp / 2 : z)
    }
    posa()
    return { o, posa, tipo: m.tipo, punto: m.punto }
  })
  // l'alone rosso della sirena: lampeggia svelto se suona, piano se e' senza corrente
  const tela2 = document.createElement('canvas'); tela2.width = tela2.height = 64
  const t2 = tela2.getContext('2d'), g2 = t2.createRadialGradient(32, 32, 0, 32, 32, 32)
  g2.addColorStop(0, 'rgba(255,40,25,.95)'); g2.addColorStop(0.35, 'rgba(255,40,25,.55)'); g2.addColorStop(1, 'rgba(255,40,25,0)'); t2.fillStyle = g2; t2.fillRect(0, 0, 64, 64)
  const alone = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(tela2), depthWrite: false, depthTest: false, toneMapped: false }))
  alone.visible = false
  const sirena = sopra.find((s) => s.tipo === 'sirena')
  if (sirena) { alone.position.set(0, 0.0405, 0.024); sirena.o.add(alone) }
  let ritmo = 0, giro = null, suAccesa = false
  const lampo = (si) => {
    suAccesa = si
    const lente = sirena?.o.userData.lente
    if (!lente) return
    lente.emissiveIntensity = si ? 2.4 : 0
    alone.visible = si; alone.scale.setScalar(ritmo === 260 ? 0.85 : 0.55)
    avvia()
  }
  const allarma = (ms) => { // 0 = tutto tranquillo
    if (ms === ritmo) return
    ritmo = ms
    clearInterval(giro)
    lampo(ms > 0)
    if (ms > 0 && !fermo) giro = setInterval(() => lampo(!suAccesa), ms)
  }

  // ---- disegno
  const v3 = new THREE.Vector3()
  let larghi = {}, usati = new Set(), raf = 0, vivo = true, primo = true, prima = 0, fatto = false, inVista = true, lento = 0, resaMossa = 1, densita = 1, scala = 1, pronta = false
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
    const l = p.lampada ? { piantana: 0.08, faretto: 0.07, faretti: 0.3, applique: 0.13, lampadina: 0.23, plafoniera: 0.2 }[p.forma] ?? 0.14 : 0.06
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
  // una temperatura sta dalla parte della sua stanza; quella di fuori, verso l'esterno della casa
  const versoStanza = Object.fromEntries(Object.entries(PUNTI).filter(([id]) => id.startsWith('temp-')).map(([id, p]) => {
    const q = LOCALI[p.stanza]?.pavimenti, media = (f) => q.reduce((s, r) => s + f(r), 0) / q.length
    return [id, q ? [media((r) => (r[0] + r[2]) / 2) - p.pos[0], media((r) => (r[1] + r[3]) / 2) - p.pos[2]] : [p.pos[0] - pianta.W / 2, p.pos[2] - pianta.D / 2]]
  }))
  const lato = (id) => {
    const v = versoStanza[id]
    if (!v) return undefined
    const p = PUNTI[id].pos, a = v3.set(p[0], p[1], p[2]).project(camera), ax = a.x * larg, ay = -a.y * alt, n = Math.hypot(...v) || 1
    const b = v3.set(p[0] + v[0] / n, p[1], p[2] + v[1] / n).project(camera), dx = b.x * larg - ax, dy = -b.y * alt - ay, d = Math.hypot(dx, dy) || 1
    return [dx / d, dy / d]
  }
  let posti = new Map(), scivola = false
  const segna = (passo) => {
    const raggio = !dentro ? 14 : innerWidth <= 560 ? 18 : 20, tutti = ingombri.map(([id, q]) => ({ id, r: riquadro(q) })), oggetti = tutti.filter((o) => usati.has(o.id)).map((o) => ({ ...o, lato: lato(o.id), e: Math.max(0, (larghi[o.id] ?? 0) / 2 - raggio) }))
    const pulsanti = [larg - 64, 0, larg, 64] // il tasto per rimettere al centro
    const nuovi = disponi(oggetti, { larg, alt, raggio, vietati: [...oggetti.map((o) => o.r), pulsanti], deboli: [...tutti.filter((o) => !usati.has(o.id)).map((o) => o.r), ...belli.map(riquadro)], prima: posti })
    scivola = false
    for (const { id, r, e } of oggetti) {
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
      const da = bordo(tx, ty, raggio, e)
      proietta(id, x, y, Math.atan2(ty, tx), Math.max(0, Math.hypot(tx, ty) - da), da)
    }
    posti = nuovi
  }
  const davanti = (g) => { // il muro sta tra chi guarda e la stanza
    const p = LOCALI[dentro].pavimenti, x = g.asse === 'x', k = x ? Math.cos(vista.th) : Math.sin(vista.th)
    const da = Math.min(...p.map((r) => r[x ? 1 : 0])), a = Math.max(...p.map((r) => r[x ? 3 : 2]))
    return (k > 0.25 && g.pos > a - 0.2) || (k < -0.25 && g.pos + g.sp < da + 0.2)
  }
  function quadro(ora) {
    raf = 0
    if (!vivo || !inVista || !pronta || larg < 2) return
    const dt = Math.min(0.05, prima ? (ora - prima) / 1000 : 0.016), passo = fermo || primo ? 1 : 1 - Math.exp(-7.5 * dt)
    let muove = primo
    if (volo) { // si parte piano, si arriva piano
      volo.t = Math.min(1, volo.t + dt / 0.9)
      const t = volo.t, e = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2
      for (const k of Object.keys(vista)) vista[k] = volo.da[k] + (meta[k] - volo.da[k]) * e
      if (t === 1) volo = null
      muove = true
    } else { // col dito appoggiato la casa lo segue subito, senza rincorrerlo
      const stretto = gesto && !fermo && !primo ? 1 - Math.exp(-32 * dt) : passo
      for (const k of Object.keys(vista)) muove = verso(vista, k, meta[k], stretto) || muove
    }
    for (const g of gruppi) {
      // un muro interno resta basso, ma si alza quando si guarda la stanza di cui e' lo sfondo
      const lato = g.verso ?? (g.mostra?.stanza === dentro ? g.mostra.verso : null)
      let h = !lato || Math.sin(vista.th) * lato[0] + Math.cos(vista.th) * lato[1] > 0.12 ? g.minimo : H
      if (dentro && davanti(g)) h = Math.min(h, 0.42)
      if (g.h !== h) { muove = verso(g, 'h', h, passo) || muove; struttura.altezza(g); for (const t of Object.values(tapparelle)) t.posa(); for (const a of Object.values(ante)) a.posa(); for (const s of sopra) s.posa() }
    }
    for (const l of Object.values(lampade)) if (l.v !== l.a) { muove = verso(l, 'v', l.a, passo) || muove; l.m.emissiveIntensity = l.v * 2.2; l.luce.intensity = l.v * l.forza * BAGLIORE }
    for (const t of Object.values(tapparelle)) if (t.v !== t.a || primo) { muove = verso(t, 'v', t.a, passo * 0.45) || muove; t.posa() }
    for (const t of Object.values(ante)) if (t.v !== t.a || primo) { muove = verso(t, 'v', t.a, passo * 0.5) || muove; t.posa() }

    for (const t of Object.values(climi)) if (t.v !== t.a || primo) { muove = verso(t, 'v', t.a, passo * 0.6) || muove; t.posa() }
    const g = guardaroba
    if (g) {
      if (g.v !== g.a) { muove = verso(g, 'v', g.a, passo * 0.42) || muove; let n = 0; for (const a of g.ante) if (a.userData.apre) { const q = stringi(g.v * 1.18 - n++ * 0.18, 0, 1); a.rotation.y = -a.userData.verso * q * 1.85 } }
      if (g.a && g.t < 3 && !fermo) { g.t += dt; g.cravatte.children.forEach((c, i) => { c.rotation.z = 0.09 * Math.exp(-2.2 * g.t) * Math.sin(g.t * 9 - i * 0.55) }); muove = true }
    }

    // se il muro che regge il sensore e' tagliato, il fascio parte dal taglio
    // il fascio si vede solo dentro la sua stanza
    for (const f of fasci) f.radice.visible = f.presente && dentro === f.stanza
    for (const f of fasci) f.radice.scale.y = Math.min(1, (gruppi[f.muro]?.h ?? H) / f.alto)

    if (muove || !fatto) {
      const d = vista.d / vista.zoom, x = vista.x + vista.px, z = vista.z + vista.pz
      camera.position.set(x + d * Math.sin(vista.ph) * Math.sin(vista.th), vista.y + d * Math.cos(vista.ph), z + d * Math.sin(vista.ph) * Math.cos(vista.th))
      camera.lookAt(x, vista.y, z)
      // davanti all'armadio aperto si toglie dalla vista cio' che sta in mezzo (letto, muri)
      const taglio = guardaroba?.v ? 0.5 + Math.max(0, d - 1.4) * guardaroba.v ** 3 : 0.5
      if (camera.near !== taglio) { camera.near = taglio; camera.updateProjectionMatrix() }
      camera.updateMatrixWorld()
      // se il telefono fatica, in movimento si disegna con meno punti; da ferma torna sempre nitida
      if (muove && prima && !primo) { lento = lento * 0.85 + (ora - prima) * 0.15; if (lento > 24 && resaMossa > 0.6) { resaMossa *= 0.82; lento = 16 } }
      const s = muove && !primo ? resaMossa : 1
      if (scala !== s) { scala = s; renderer.setPixelRatio(densita * s) }
      sole.position.set(W / 2 + Math.sin(vista.th - 0.75) * 10, 12.5, D / 2 + Math.cos(vista.th - 0.75) * 10)
      ombre()
      renderer.render(scena, camera)
      segna(passo)
      fatto = !muove
      tela.dataset.pose = fatto ? 'finita' : 'mossa'
      if (primo) apparsa()
      primo = false
      prima = fatto ? 0 : ora
      if (!fatto || scivola) riprendi()
      return
    }
    if (scivola) { segna(passo); riprendi() }
  }
  const riprendi = () => { if (!raf && vivo && inVista) raf = requestAnimationFrame(quadro) }
  const avvia = () => { fatto = false; if (!raf) prima = 0; riprendi() }

  const misura = new ResizeObserver(() => {
    larg = tela.clientWidth; alt = tela.clientHeight
    if (!larg || !alt) return
    densita = Math.min(Math.max(devicePixelRatio, 1.5), 2, Math.sqrt(2.8e6 / (larg * alt))); scala = 1
    renderer.setPixelRatio(densita)
    renderer.setSize(larg, alt, false)
    camera.aspect = larg / alt
    camera.updateProjectionMatrix()
    if (guardaroba?.a) apriArmadio(); else if (meta.zoom === 1 && !girata) inquadra(dentro); else rifai()
    if (!primo && !volo) for (const k of ['x', 'y', 'z', 'd']) vista[k] = meta[k]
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
    volo = null
    dita.set(e.pointerId, { x: e.clientX, y: e.clientY })
    try { tela.setPointerCapture(e.pointerId) } catch { /* gia' rilasciato */ }
    gesto = dita.size === 2 ? { due: centro(), zoom: meta.zoom } : { x: e.clientX, y: e.clientY, th: meta.th, ph: meta.ph, t: e.timeStamp, vel: 0, mosso: dita.size > 1 || !!gesto?.due }
  }
  const muovi = (e) => {
    if (!dita.has(e.pointerId) || !gesto) return
    if (guardaroba?.a) { if (Math.hypot(e.clientX - gesto.x, e.clientY - gesto.y) > 8) gesto.mosso = true; return }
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
    zoomato(true)
    const th = gesto.th - dx * (alDito ? 0.0095 : 0.007)
    gesto.vel = (th - meta.th) / Math.max(1, e.timeStamp - gesto.t); gesto.t = e.timeStamp
    meta.th = th
    if (e.pointerType === 'mouse' || libera) meta.ph = stringi(gesto.ph - dy * 0.005, 0.08, 1.2)
    rifai(); avvia()
  }
  const su = (e) => {
    if (!dita.delete(e.pointerId) || !gesto) return
    if (guardaroba?.a) { // ad armadio aperto si guarda e basta: un tocco apre le cravatte
      if (!dita.size) { if (gesto && !gesto.mosso && e.type === 'pointerup') armadio('vedi'); gesto = null }
      return
    }
    if (dita.size) return
    if (!gesto.due && gesto.mosso && !fermo && e.timeStamp - gesto.t < 60) { meta.th += stringi(gesto.vel * 160, -0.6, 0.6); rifai(); avvia() }
    if (!gesto.due && !gesto.mosso && e.type === 'pointerup') {
      const r = tela.getBoundingClientRect(), raggi = new THREE.Raycaster()
      raggi.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera)
      if (guardaroba && dentro === guardaroba.stanza && raggi.intersectObjects(guardaroba.ante).length) { gesto = null; armadio('apri'); return }
      const colpo = raggi.intersectObjects(pavimenti)[0]
      if (colpo && meta.zoom < 1.02) tocca(colpo.object.userData.stanza)
    }
    gesto = null
  }
  const dueDita = (e) => { if (e.touches.length > 1 && e.cancelable) e.preventDefault() }
  const rotella = (e) => { if (guardaroba?.a) return; if (!libera && !e.ctrlKey && !e.metaKey) return; e.preventDefault(); const r = tela.getBoundingClientRect(); zooma(meta.zoom * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)), e.clientX - r.left - larg / 2, e.clientY - r.top - alt / 2) }
  const eventi = [['pointerdown', giu], ['pointermove', muovi], ['pointerup', su], ['pointercancel', su], ['touchstart', dueDita], ['touchmove', dueDita], ['wheel', rotella], ['webglcontextlost', () => persa()]]
  for (const [n, f] of eventi) tela.addEventListener(n, f, { passive: false })

  // il primo quadro si mostra solo quando i materiali sono pronti: niente bozze a schermo
  let chiesta = false
  const prepara = () => {
    if (chiesta) return
    chiesta = true
    const via = () => { if (vivo && !pronta) { pronta = true; avvia() } }
    renderer.compileAsync(scena, camera).then(via, via)
    setTimeout(via, 4000)
  }

  const caricatore = new THREE.TextureLoader()
  const scoperto = pianta.balcone?.pavimenti ?? [], acqua = bagnato(scoperto, riflessi.texture)
  scena.add(acqua)
  // cio' che sta davanti alla pioggia: muri all'altezza di adesso, parapetto e divisorio
  const lati = [[pianta.balcone?.ringhiera, 0.96], [pianta.balcone?.divisori, 1.7]].flatMap(([l, h]) => (l ?? []).map(([[ax, az], [bx, bz]]) => [Math.min(ax, bx) - 0.08, Math.min(az, bz) - 0.08, Math.max(ax, bx) + 0.08, Math.max(az, bz) + 0.08, h]))
  const pioggia = creaPioggia(velo, camera, scoperto.map(([a, b, c, d]) => [a + 0.12, b + 0.06, c - 0.08, d - 0.12]), Object.values(LOCALI).flatMap((l) => l.pavimenti).map(([a, b, c, d]) => [a - 0.12, b - 0.12, c + 0.12, d + 0.12]),
    () => [...lati, ...gruppi.map((g) => (g.asse === 'x' ? [g.da, g.pos, g.a, g.pos + g.sp, g.h] : [g.pos, g.da, g.pos + g.sp, g.a, g.h]))])
  return {
    inquadra,
    apriArmadio,
    pioggia(si) { pioggia.accendi(si); if (acqua.visible !== !!si) { acqua.visible = !!si; fatto = false; avvia() } },
    chiudiArmadio() { chiudiArmadio(); inquadra(dentro) },
    // le cravatte appese: immagini gia' scaricate, appoggiate su fogli trasparenti lungo il bastone
    async vesti(immagini) {
      const g = guardaroba
      if (!g) return
      const viste = immagini.slice(0, 14), mappe = await Promise.all(viste.map((u) => caricatore.loadAsync(u).catch(() => null)))
      if (!vivo) return
      for (const c of g.cravatte.children) { c.geometry.dispose(); c.material.map.dispose(); c.material.dispose() }
      g.cravatte.clear()
      const { x, largo, alto } = g.vano, buone = mappe.filter(Boolean), passo = Math.min(0.27, (largo - 0.3) / Math.max(1, buone.length - 1))
      buone.forEach((map, i) => {
        map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4
        const h = 1.25, l = Math.min(0.55, (h * map.image.width) / map.image.height)
        const foglio = new THREE.Mesh(new THREE.PlaneGeometry(l, h).translate(0, -h / 2, 0), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }))
        foglio.position.set(x + (i - (buone.length - 1) / 2) * passo, alto - 0.3, -0.02 + i * 0.004)
        foglio.renderOrder = 2 + i
        g.cravatte.add(foglio)
      })
      g.t = 0; avvia()
    },
    ruota: (d) => { girata = true; meta.th += d; rifai(); avvia() },
    libera: (si) => { libera = si },
    // la tinta della luce segue l'ora e il tempo; la casa resta sempre chiara
    giornata(come) {
      const [colore, forza, aria, quanta] = LUCI[come] ?? LUCI.giorno
      sole.color.set(colore); sole.intensity = forza; ambiente.color.set(aria); ambiente.intensity = quanta
      fatto = false; avvia()
    },
    tv(accesa) {
      if (!schermoTv) return
      schermoTv.emissiveIntensity = accesa ? 0.95 : 0
      fatto = false; avvia()
    },
    aggiorna(dispositivi, visibili = dispositivi.map((d) => d.punto), larghezze = {}) { // larghezze: quanto occupa ogni segno con la sua scritta
      usati = new Set(visibili); larghi = larghezze
      for (const [id, l] of Object.entries(lampade)) { const x = dispositivi.find((d) => d.punto === id); l.a = x?.stato.on ? 0.25 + ((x.stato.lum ?? 100) / 100) * 0.75 : 0 }
      for (const [id, t] of Object.entries(tapparelle)) { const x = dispositivi.find((d) => d.punto === id); t.a = x ? x.stato.pos / 100 : 1 }
      for (const [id, t] of Object.entries(climi)) {
        const k = dispositivi.find((d) => d.punto === id)?.stato, tinta = k?.modo === 'Freddo' ? '#6fc3ff' : k?.modo === 'Auto' ? '#6fe0c8' : '#ff9a55'
        t.aria.visible = !!k?.on; t.a = k?.on ? 1 : 0
        t.m.color.set(tinta)
        t.led.material.color.set(k?.on ? tinta : '#e6e6e3')
      }
      // aperta solo se il sensore lo dice: se tace resta chiusa
      for (const [id, a] of Object.entries(ante)) a.a = dispositivi.find((d) => d.punto === id)?.stato.aperto === true ? 1 : 0
      for (const s of sopra) {
        const x = dispositivi.find((d) => d.tipo === s.tipo && (!s.punto || d.punto === s.punto))
        s.o.visible = !!x
        if (s.tipo === 'contatore') { s.o.userData.spia.emissiveIntensity = x && x.stato.w >= 5 ? 1.8 : 0.12; fatto = false }
      } // si disegna solo cio' che e' davvero in casa
      const sir = dispositivi.find((d) => d.tipo === 'sirena')?.stato
      allarma(sir?.suona ? 260 : sir?.corrente === false ? 900 : 0)
      for (const f of fasci) { const x = dispositivi.find((d) => d.punto === f.id); f.presente = !!x; f.colora(x?.stato.movimento === true) }
      prepara(); avvia()
    },
    distruggi() {
      vivo = false
      pioggia.ferma()
      clearInterval(giro)
      cancelAnimationFrame(raf)
      misura.disconnect(); occhio.disconnect()
      for (const [n, f] of eventi) tela.removeEventListener(n, f)
      scena.traverse((o) => { o.geometry?.dispose(); for (const m of [o.material].flat()) { m?.map?.dispose(); m?.bumpMap?.dispose(); m?.dispose?.() } })
      for (const { luce } of Object.values(lampade)) luce.dispose()
      provino.dispose(); riflessi.dispose()
      renderer.dispose(); renderer.forceContextLoss() // il telefono concede poca memoria grafica: si restituisce subito
    },
  }
}
