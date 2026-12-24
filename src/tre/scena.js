import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

const BASSO = 0.92, INTERNO = 1.15
const fermo = matchMedia('(prefers-reduced-motion: reduce)').matches

function trama(tipo) {
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const g = c.getContext('2d')
  if (tipo === 'legno') {
    const toni = ['#c9a57c', '#c29d73', '#cfae87', '#bd976d', '#c7a278']
    for (let r = 0; r < 8; r++) for (let k = -1; k < 3; k++) {
      g.fillStyle = toni[(r * 3 + k * 2 + 5) % 5]
      g.fillRect(k * 256 + (r % 3) * 85, r * 64, 255, 63)
    }
  } else {
    g.fillStyle = '#b9bfbf'; g.fillRect(0, 0, 512, 512)
    for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) { g.fillStyle = (r + k) % 2 ? '#dfe3e2' : '#d8dddc'; g.fillRect(k * 128 + 2, r * 128 + 2, 124, 124) }
  }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

export function creaScena(tela, pianta, { proietta, tocca }) {
  const { W, D, H, locali: LOCALI, muri: MURI, finestre: FINESTRE, punti: PUNTI } = pianta
  const renderer = new THREE.WebGLRenderer({ canvas: tela, antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05

  const scena = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(28, 1, 1, 80)
  const mat = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra })
  const M = {
    muro: mat('#f3eee7'), taglio: mat('#4a3c30'), infisso: mat('#ffffff', { roughness: 0.5 }),
    vetro: new THREE.MeshStandardMaterial({ color: '#a9c9d2', transparent: true, opacity: 0.32, roughness: 0.1, depthWrite: false }),
    stecca: mat('#ddd6cc'), stoffa: mat('#8f9d98'), stoffa2: mat('#a7b3ae'), bianco: mat('#fbfaf8', { roughness: 0.4 }),
    legno: mat('#a67c52'), scuro: mat('#3a3029', { roughness: 0.5 }), lino: mat('#efe9e0'), verde: mat('#14917f'), acciaio: mat('#c3c7c8', { roughness: 0.35, metalness: 0.4 }),
    tappeto: mat('#e4dccf', { roughness: 1 }), foglia: mat('#4f8a62'), coccio: mat('#c98f6b'),
  }
  const metti = (geo, m, x, y, z, padre = scena) => {
    const o = new THREE.Mesh(geo, m)
    o.position.set(x, y, z)
    o.castShadow = o.receiveShadow = true
    padre.add(o)
    return o
  }
  // blocco appoggiato: x, z = angolo; y = quota di partenza
  const blocco = (m, x, z, l, p, h, y = 0, r = 0.03) =>
    metti(new RoundedBoxGeometry(l, h, p, 3, Math.min(r, l / 2.1, p / 2.1, h / 2.1)), m, x + l / 2, y + h / 2, z + p / 2)

  // luce naturale
  scena.add(new THREE.HemisphereLight('#fff6ea', '#6b5a4c', 1.15))
  const sole = new THREE.DirectionalLight('#fff0dc', 1.7)
  sole.position.set(9, 14, 13)
  sole.target.position.set(W / 2, 0, D / 2)
  sole.castShadow = true
  sole.shadow.mapSize.set(2048, 2048)
  Object.assign(sole.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 2, far: 36 })
  sole.shadow.bias = -0.0004
  sole.shadow.normalBias = 0.03
  sole.shadow.radius = 5
  scena.add(sole, sole.target)

  // base e pavimenti
  metti(new RoundedBoxGeometry(W + 0.9, 0.22, D + 0.9, 4, 0.1), M.lino, W / 2, -0.13, D / 2)
  const pavimenti = []
  const trame = { legno: trama('legno'), piastrelle: trama('piastrelle') }
  for (const [stanza, l] of Object.entries(LOCALI)) for (const [x0, z0, x1, z1] of l.pavimenti) {
    const geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2)
    const uv = geo.attributes.uv, p = geo.attributes.position, passo = l.materiale === 'legno' ? 1.6 : 1.2
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (p.getX(i) + (x0 + x1) / 2) / passo, (p.getZ(i) + (z0 + z1) / 2) / passo)
    const o = metti(geo, mat('#ffffff', { map: trame[l.materiale] }), (x0 + x1) / 2, 0.002, (z0 + z1) / 2)
    o.castShadow = false
    o.userData.stanza = stanza
    pavimenti.push(o)
  }

  // muri: pezzi pieni fra le aperture, la cui altezza si abbassa quando coprono la vista
  const gruppi = MURI.map((m) => {
    const pezzi = []
    const pezzo = (a, b, y0, y1) => {
      if (b - a < 0.01 || y1 - y0 < 0.01) return
      const geo = m.asse === 'x' ? new THREE.BoxGeometry(b - a, 1, m.sp) : new THREE.BoxGeometry(m.sp, 1, b - a)
      const o = new THREE.Mesh(geo, [M.muro, M.muro, M.taglio, M.muro, M.muro, M.muro])
      o.castShadow = o.receiveShadow = true
      const c = (a + b) / 2, t = m.pos + m.sp / 2
      o.position.set(m.asse === 'x' ? c : t, 0, m.asse === 'x' ? t : c)
      scena.add(o)
      pezzi.push({ o, y0, y1 })
    }
    let q = m.da
    for (const [a, b, y0, y1] of m.aperture) { pezzo(q, a, 0, H); pezzo(a, b, 0, y0); pezzo(a, b, y1, H); q = b }
    pezzo(q, m.a, 0, H)
    return { verso: m.verso, pezzi, h: m.verso ? H : INTERNO }
  })
  const altezza = (g) => g.pezzi.forEach(({ o, y0, y1 }) => {
    const h = Math.min(y1, g.h) - y0
    o.visible = h > 0.01
    if (o.visible) { o.scale.y = h; o.position.y = y0 + h / 2 }
  })
  gruppi.forEach(altezza)

  // finestre e tapparelle
  const tapparelle = {}
  for (const f of FINESTRE) {
    const g = new THREE.Group(), l = f.a - f.da, h = f.y1 - f.y0, b = 0.06
    g.position.set(f.asse === 'x' ? (f.da + f.a) / 2 : f.pos, f.y0, f.asse === 'x' ? f.pos : (f.da + f.a) / 2)
    if (f.asse === 'z') g.rotation.y = -Math.PI / 2
    scena.add(g)
    const asta = (w, hh, x, y) => metti(new THREE.BoxGeometry(w, hh, 0.08), M.infisso, x, y, 0, g)
    asta(l, b, 0, b / 2); asta(l, b, 0, h - b / 2); asta(b, h, -l / 2 + b / 2, h / 2); asta(b, h, l / 2 - b / 2, h / 2)
    if (f.ante !== 1) asta(b, h, 0, h / 2)
    const vetro = metti(new THREE.PlaneGeometry(l - b, h - b), M.vetro, 0, h / 2, 0, g)
    vetro.material.side = THREE.DoubleSide
    vetro.castShadow = vetro.receiveShadow = false
    if (f.tapparella) {
      metti(new RoundedBoxGeometry(l + 0.1, 0.2, 0.2, 3, 0.04), M.infisso, 0, h + 0.08, 0.02, g)
      const n = 16, passo = h / n, stecche = []
      for (let i = 0; i < n; i++) stecche.push(metti(new RoundedBoxGeometry(l, passo * 0.9, 0.035, 2, 0.012), M.stecca, 0, h - passo * (i + 0.5), 0.075, g))
      tapparelle[f.tapparella] = { stecche, v: 1, a: 1 }
    }
  }
  // porte e arredi: arrivano con la pianta, dopo l'accesso
  const FORME = { scatola: THREE.BoxGeometry, tonda: RoundedBoxGeometry, cilindro: THREE.CylinderGeometry, sfera: THREE.SphereGeometry, ico: THREE.IcosahedronGeometry }
  for (const [tipo, a, m, pos, sz, senzaOmbra] of pianta.arredi) {
    const o = metti(new FORME[tipo](...a), M[m], ...pos)
    o.scale.z = sz
    if (senzaOmbra) o.castShadow = false
  }

  // clima, con il getto d'aria
  const climi = {}
  for (const [id, p] of Object.entries(PUNTI)) if (p.clima) {
    const [cx, cy, cz] = p.pos
    metti(new RoundedBoxGeometry(0.22, 0.3, 1, 4, 0.06), M.bianco, cx, cy, cz)
    const led = metti(new THREE.BoxGeometry(0.01, 0.02, 0.12), new THREE.MeshBasicMaterial({ color: '#8a8279' }), cx + 0.112, cy - 0.04, cz + 0.34)
    const aria = new THREE.Group()
    const m = new THREE.MeshBasicMaterial({ color: '#ff9a55', transparent: true, opacity: 0.75, depthWrite: false })
    for (const dz of [-0.32, 0, 0.32]) {
      const curva = new THREE.CatmullRomCurve3([[0.16, -0.12], [0.5, -0.38], [0.8, -0.5], [1.15, -0.8]].map(([x, y]) => new THREE.Vector3(cx + x, cy + y, cz + dz)))
      aria.add(new THREE.Mesh(new THREE.TubeGeometry(curva, 24, 0.016, 8), m))
    }
    scena.add(aria)
    climi[id] = { led, aria, m }
  }

  // lampade
  const lampade = {}
  for (const [id, p] of Object.entries(PUNTI)) if (p.lampada) {
    const [x, y, z] = p.pos
    const m = new THREE.MeshStandardMaterial({ color: '#efe9e0', emissive: '#ffb84d', emissiveIntensity: 0, roughness: 0.6 })
    const palla = metti(new THREE.SphereGeometry(0.13, 28, 20), m, x, y, z)
    palla.castShadow = false
    metti(new THREE.CylinderGeometry(0.008, 0.008, 0.42, 8), M.scuro, x, y + 0.33, z).castShadow = false
    const luce = new THREE.PointLight('#ffb765', 0, p.raggio, 1.5)
    luce.position.set(x, y - 0.15, z)
    scena.add(luce)
    lampade[id] = { m, luce, v: 0, a: 0 }
  }

  // inquadratura
  const raggioCasa = Math.hypot(W, D) * 0.533
  const vista = { x: W / 2, z: D / 2, r: raggioCasa, th: 0.62, ph: 0.72 }
  const meta = { ...vista }
  const inquadra = (stanza) => {
    const l = LOCALI[stanza]
    Object.assign(meta, l ? { x: l.centro[0], z: l.centro[1], r: l.raggio } : { x: W / 2, z: D / 2, r: raggioCasa })
    avvia()
  }
  const v3 = new THREE.Vector3()
  let larg = 1, alt = 1, raf = 0, vivo = true, primo = true, prima = 0

  const verso = (o, k, a, passo) => { const d = a - o[k]; if (Math.abs(d) < 0.002) { o[k] = a; return false } o[k] += d * passo; return true }
  function quadro(ora) {
    raf = 0
    if (!vivo) return
    const dt = Math.min(0.05, prima ? (ora - prima) / 1000 : 0.016)
    prima = ora
    const passo = fermo || primo ? 1 : 1 - Math.exp(-7 * dt)
    let muove = false, ombre = primo
    for (const k of ['x', 'z', 'r', 'th', 'ph']) muove = verso(vista, k, meta[k], passo) || muove
    for (const g of gruppi) if (g.verso) {
      const vicino = Math.sin(vista.th) * g.verso[0] + Math.cos(vista.th) * g.verso[1] > 0.12
      if (g.h !== (vicino ? BASSO : H)) { muove = verso(g, 'h', vicino ? BASSO : H, passo) || muove; altezza(g); ombre = true }
    }
    for (const l of Object.values(lampade)) if (l.v !== l.a) {
      muove = verso(l, 'v', l.a, passo) || muove
      l.luce.intensity = l.v * 15
      l.m.emissiveIntensity = l.v * 2.4
    }
    for (const t of Object.values(tapparelle)) if (t.v !== t.a || primo) {
      muove = verso(t, 'v', t.a, passo * 0.5) || muove
      const n = t.stecche.length
      t.stecche.forEach((s, i) => { s.visible = i < Math.round((1 - t.v) * n) })
      ombre = true
    }
    const dist = (vista.r / Math.tan((camera.fov * Math.PI) / 360) / Math.min(1.12, larg / alt)) * 1.1
    camera.position.set(vista.x + dist * Math.sin(vista.ph) * Math.sin(vista.th), 0.5 + dist * Math.cos(vista.ph), vista.z + dist * Math.sin(vista.ph) * Math.cos(vista.th))
    camera.lookAt(vista.x, 0.5, vista.z)
    if (ombre) renderer.shadowMap.needsUpdate = true
    renderer.render(scena, camera)
    camera.updateMatrixWorld()
    for (const [id, p] of Object.entries(PUNTI)) {
      v3.set(...p.pos).project(camera)
      proietta(id, ((v3.x + 1) / 2) * larg, ((1 - v3.y) / 2) * alt)
    }
    primo = false
    if (muove) avvia(); else prima = 0
  }
  const avvia = () => { if (!raf && vivo) raf = requestAnimationFrame(quadro) }

  const misura = new ResizeObserver(() => {
    larg = tela.clientWidth; alt = tela.clientHeight
    if (!larg || !alt) return
    renderer.setSize(larg, alt, false)
    camera.aspect = larg / alt
    camera.updateProjectionMatrix()
    avvia()
  })
  misura.observe(tela)

  // trascina per girare, tocca un pavimento per entrare nella stanza
  let dito = null
  const giu = (e) => { if (e.isPrimary) dito = { x: e.clientX, y: e.clientY, th: meta.th, ph: meta.ph, mosso: false } }
  const muovi = (e) => {
    if (!dito || !e.isPrimary) return
    const dx = e.clientX - dito.x, dy = e.clientY - dito.y
    if (!dito.mosso && Math.hypot(dx, dy) < 6) return
    if (!dito.mosso) { dito.mosso = true; try { tela.setPointerCapture(e.pointerId) } catch { /* puntatore gia' rilasciato */ } }
    meta.th = dito.th - dx * 0.008
    if (e.pointerType === 'mouse') meta.ph = Math.min(1.15, Math.max(0.15, dito.ph - dy * 0.005))
    avvia()
  }
  const su = (e) => {
    if (dito && !dito.mosso && e.type === 'pointerup') {
      const r = tela.getBoundingClientRect(), raggio = new THREE.Raycaster()
      raggio.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera)
      const colpo = raggio.intersectObjects(pavimenti)[0]
      if (colpo) tocca(colpo.object.userData.stanza)
    }
    dito = null
  }
  tela.addEventListener('pointerdown', giu)
  tela.addEventListener('pointermove', muovi)
  tela.addEventListener('pointerup', su)
  tela.addEventListener('pointercancel', su)

  return {
    inquadra,
    ruota: (d) => { meta.th += d; avvia() },
    aggiorna(dispositivi) {
      for (const [id, l] of Object.entries(lampade)) { const x = dispositivi.find((d) => d.punto === id); l.a = x?.stato.on ? 0.25 + (x.stato.lum / 100) * 0.75 : 0 }
      for (const [id, t] of Object.entries(tapparelle)) { const x = dispositivi.find((d) => d.punto === id); t.a = x ? x.stato.pos / 100 : 1 }
      for (const [id, t] of Object.entries(climi)) {
        const k = dispositivi.find((d) => d.punto === id)?.stato
        const tinta = k?.modo === 'Freddo' ? '#6fc3ff' : k?.modo === 'Auto' ? '#6fe0c8' : '#ff9a55'
        t.aria.visible = !!k?.on
        t.m.color.set(tinta)
        t.led.material.color.set(k?.on ? tinta : '#8a8279')
      }
      avvia()
    },
    distruggi() {
      vivo = false
      cancelAnimationFrame(raf)
      misura.disconnect()
      scena.traverse((o) => { o.geometry?.dispose(); for (const m of [o.material].flat()) { m?.map?.dispose(); m?.dispose?.() } })
      renderer.dispose()
    },
  }
}
