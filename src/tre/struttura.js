// Muri, pavimenti, porte e finestre. Ogni muro ha un'altezza di taglio: la abbassa la scheda grafica,
// cosi' muro, infissi, zoccolo e porta si tagliano tutti insieme e in modo netto.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { materiale, stendi } from './materiali.js'
import { battiscopa } from './contorno.js'

const VERTICE = `vec3 transformed = vec3(position);
  if (basso > uTaglio - .004) transformed = vec3(0., -60., 0.); else transformed.y = min(transformed.y, uTaglio);`
function tagliabile(m, taglio) {
  m.onBeforeCompile = (s) => { s.uniforms.uTaglio = taglio; s.vertexShader = 'uniform float uTaglio; attribute float basso;\n' + s.vertexShader.replace('#include <begin_vertex>', VERTICE) }
  m.customProgramCacheKey = () => 'taglio'
  return m
}

export function creaStruttura(scena, pianta, { basso: BASSO, interno: INTERNO }) {
  const { H } = pianta
  const gruppi = pianta.muri.map((m) => {
    const minimo = m.verso ? BASSO : m.h ?? INTERNO
    return { ...m, minimo, h: minimo, taglio: { value: minimo }, legati: [], pezzi: {} }
  })
  const unita = new THREE.Matrix4()
  // un pezzo del muro n: scatola da y0 a y1, con centro cx,cz; sopra = materiale della faccia di taglio
  const pezzo = (g, m, l, p, cx, cz, y0, y1, { sopra, matrice = unita, dove = g } = {}) => {
    if (l < 0.004 || p < 0.002 || y1 - y0 < 0.002) return
    const geo = new THREE.BoxGeometry(l, y1 - y0, p).translate(cx, (y0 + y1) / 2, cz).toNonIndexed().applyMatrix4(matrice)
    const mat = materiale(m)
    if (mat.userData.passo) stendi(geo, mat.userData.passo)
    geo.setAttribute('basso', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count).fill(y0), 1))
    const parte = (geoP, k) => (dove.pezzi[k] ??= []).push(geoP)
    if (!sopra) return parte(geo, m)
    // la faccia superiore (12..17) prende il colore del taglio
    const estrai = (a, b) => { const q = new THREE.BufferGeometry(); for (const [k, at] of Object.entries(geo.attributes)) q.setAttribute(k, new THREE.BufferAttribute(at.array.slice(a * at.itemSize, b * at.itemSize), at.itemSize)); return q }
    parte(mergeGeometries([estrai(0, 12), estrai(18, 36)]), m); parte(estrai(12, 18), sopra)
  }

  for (const g of gruppi) {
    const x = g.asse === 'x', c = g.pos + g.sp / 2
    const tratto = (m, a, b, y0, y1, sp = g.sp, fuori = 0, o) => (x ? pezzo(g, m, b - a, sp, (a + b) / 2, c + fuori, y0, y1, o) : pezzo(g, m, sp, b - a, c + fuori, (a + b) / 2, y0, y1, o))
    const muro = (a, b, y0, y1) => tratto('intonaco', a, b, y0, y1, g.sp, 0, { sopra: 'taglio' })
    const dentro = g.verso ? -(x ? g.verso[1] : g.verso[0]) : 0
    let q = g.da
    for (const [a, b, y0, y1] of [...g.aperture, [g.a, g.a, 0, H]]) {
      muro(q, a, 0, H)
      if (b > a) {
        muro(a, b, 0, y0); muro(a, b, y1, H)
        // coprifili delle porte interne
        if (!dentro && y0 === 0) {
          const s = 0.065, sp = g.sp + 0.036, legno = 'legno:#7a4a28'
          tratto(legno, a - s, a + 0.02, 0, y1 + s, sp); tratto(legno, b - 0.02, b + s, 0, y1 + s, sp); tratto(legno, a + 0.02, b - 0.02, y1 - 0.02, y1 + s, sp)
        }
      }
      q = b
    }
    if (dentro) { // cornice in alto, solo verso l'interno
      tratto('intonaco', g.da, g.a, H - 0.05, H - 0.004, 0.05, dentro * (g.sp / 2 + 0.025)); tratto('intonaco', g.da, g.a, H - 0.085, H - 0.05, 0.026, dentro * (g.sp / 2 + 0.013))
    }
  }

  // battiscopa: un giro continuo lungo tutti i muri, solo dove davanti c'e' un pavimento
  for (const [x0, z0, x1, z1] of battiscopa(pianta)) pezzo(gruppi[0], 'zoccolo', x1 - x0, z1 - z0, (x0 + x1) / 2, (z0 + z1) / 2, 0, 0.075)

  // porte e finestre con un sensore: quell'anta resta un oggetto a parte, per poterla aprire
  const ante = {}
  const sensori = (pianta.mobili ?? []).filter((m) => m.tipo === 'sensore').flatMap(({ pos: [x, z] }) => {
    const id = Object.entries(pianta.punti ?? {}).find(([, p]) => Math.hypot(p.pos[0] - x, p.pos[2] - z) < 0.3)?.[0]
    return id ? [{ id, x, z }] : []
  })
  const anta = (id, g, x, z, angolo) => (ante[id] = { g, x, z, angolo, v: 0, a: 0, taglio: { value: g.minimo }, pezzi: {} })

  // un'anta non deve infilarsi nel letto: si apre fin dove c'e' posto
  const letti = (pianta.mobili ?? []).filter((m) => m.tipo === 'letto')
  const nelLetto = (x, z) => letti.some(({ pos, gira = 0, largo = 1.8, lungo = 2.12 }) => {
    const dx = x - pos[0], dz = z - pos[1], u = dx * Math.cos(gira) - dz * Math.sin(gira), v = dx * Math.sin(gira) + dz * Math.cos(gira)
    return Math.abs(u) < largo / 2 + 0.09 && v > -0.08 && v < lungo + 0.09
  })
  const apertura = (cardine, dir, lungo, verso) => {
    let a = 1.15
    const urta = () => [0.3, 0.5, 0.7, 0.85, 1].some((k) => {
      const q = dir.clone().multiplyScalar(lungo * k).applyAxisAngle(new THREE.Vector3(0, 1, 0), verso * a).add(cardine)
      return nelLetto(q.x, q.z)
    })
    while (a > 0.35 && urta()) a -= 0.05
    return verso * a
  }

  // finestre: telaio, ante, vetri, maniglia; con tapparella vera se il punto la comanda
  const tapparelle = {}
  for (const f of pianta.finestre) {
    const g = gruppi[f.muro ?? gruppi.findIndex((m) => m.verso && m.asse === f.asse && f.pos > m.pos - 0.01 && f.pos < m.pos + m.sp + 0.01)]
    if (!g) continue
    const L = f.a - f.da, A = f.y1 - f.y0, mt = new THREE.Matrix4(), legno = `legno:${f.colore ?? '#f4f1ea'}`
    // z locale positiva = fuori
    const fuori = f.asse === 'x' ? (g.verso[1] > 0 ? 0 : Math.PI) : g.verso[0] > 0 ? Math.PI / 2 : -Math.PI / 2
    mt.makeRotationY(fuori).setPosition(f.asse === 'x' ? (f.da + f.a) / 2 : f.pos, 0, f.asse === 'x' ? f.pos : (f.da + f.a) / 2)
    let mobile = null, qualeAnta = -1
    const s = (m, x0, x1, y0, y1, p, z = 0) => pezzo(g, m, x1 - x0, p, (x0 + x1) / 2, z, f.y0 + y0, f.y0 + y1, mobile ? { matrice: mobile.matrice, dove: mobile } : { matrice: mt })
    const t = 0.045, n = f.ante ?? 2, la = (L - 2 * t) / n, st = 0.062
    const suo = sensori.find((q) => Math.abs((f.asse === 'x' ? q.z : q.x) - f.pos) < 0.3 && (f.asse === 'x' ? q.x : q.z) > f.da - 0.1 && (f.asse === 'x' ? q.x : q.z) < f.a + 0.1)
    let apribile = null
    if (suo) { // si apre verso casa l'anta del sensore; se li' c'e' il letto, quella laterale libera
      const lx = new THREE.Vector3(suo.x, 0, suo.z).applyMatrix4(mt.clone().invert()).x
      const delSensore = Math.min(n - 1, Math.max(0, Math.floor((lx + L / 2 - t) / la)))
      const prova = (i) => {
        const sinistra = i < n / 2, cardine = -L / 2 + t + la * (i + (sinistra ? 0 : 1))
        const h = new THREE.Vector3(cardine, 0, -0.04).applyMatrix4(mt), lungo = new THREE.Vector3(sinistra ? 1 : -1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), fuori)
        return { i, cardine, h, angolo: apertura(h, lungo, la, sinistra ? 1 : -1) }
      }
      const scelta = [delSensore, 0, n - 1].map(prova).find((c) => Math.abs(c.angolo) >= 1) ?? prova(delSensore)
      const { h, angolo } = scelta
      qualeAnta = scelta.i
      apribile = anta(suo.id, g, h.x, h.z, angolo)
      apribile.matrice = new THREE.Matrix4().makeTranslation(-h.x, 0, -h.z).multiply(mt)
    }
    s(legno, -L / 2, -L / 2 + t, 0, A, 0.1); s(legno, L / 2 - t, L / 2, 0, A, 0.1); s(legno, -L / 2 + t, L / 2 - t, A - t, A, 0.1); s(legno, -L / 2 + t, L / 2 - t, 0, 0.03, 0.1)
    for (let i = 0; i < n; i++) {
      const a = -L / 2 + t + la * i + 0.002, b = a + la - 0.004
      mobile = i === qualeAnta ? apribile : null
      s(legno, a, a + st, 0.035, A - t - 0.004, 0.056, -0.012); s(legno, b - st, b, 0.035, A - t - 0.004, 0.056, -0.012)
      for (const [y0, y1] of [[0.035, 0.035 + st * 1.4], [A - t - 0.004 - st, A - t - 0.004], ...(f.traversa ? [[f.traversa - 0.035, f.traversa + 0.035]] : [])]) s(legno, a + st, b - st, y0, y1, 0.05, -0.012)
      s('vetro', a + st, b - st, 0.035 + st, A - t - st, 0.006, -0.01)
    }
    const m = n === 1 ? L / 2 - t - st / 2 : 0
    // la maniglia segue l'anta che la porta
    const inizio = -L / 2 + t + la * qualeAnta
    mobile = apribile && m > inizio - 0.03 && m < inizio + la + 0.03 ? apribile : null
    s('ottone', m - 0.014, m + 0.014, A * 0.47 - 0.06, A * 0.47 + 0.06, 0.008, -0.045); s('ottone', m - 0.008, m + 0.008, A * 0.47 - 0.09, A * 0.47 + 0.01, 0.014, -0.066)
    if (f.tapparella) {
      const N = Math.ceil(A / 0.052), geo = new THREE.BoxGeometry(L - 0.06, 0.047, 0.014)
      const telo = new THREE.InstancedMesh(geo, materiale('laccato:#ddd6ca'), N)
      telo.frustumCulled = false; telo.receiveShadow = true
      telo.matrixAutoUpdate = false; telo.matrix.copy(mt).multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.065))
      scena.add(telo)
      const q = new THREE.Matrix4()
      tapparelle[f.tapparella] = {
        v: 1, a: 1,
        posa() { // il telo scorre intero: quello che supera l'architrave o il taglio del muro non si vede
          for (let i = 0; i < N; i++) { const y = f.y0 + this.v * A + (i + 0.5) * (A / N), su = y < f.y1 - 0.02 && y < g.h; telo.setMatrixAt(i, q.makeScale(su ? 1 : 0, su ? 1 : 0, su ? 1 : 0).setPosition(0, y, 0)) }
          telo.instanceMatrix.needsUpdate = true
        },
      }
    }
  }

  // porte: anta con riquadri e maniglia, girata sul cardine
  for (const p of pianta.porte ?? []) {
    const g = gruppi[p.muro], mt = new THREE.Matrix4().makeRotationY(p.gira).setPosition(p.perno[0], 0, p.perno[1]), L = p.largo ?? 0.74, A = p.alto ?? 2.05, legno = `legno:${p.colore ?? '#7a4a28'}`
    const punta = (giro, l) => [p.perno[0] + Math.cos(giro) * l, p.perno[1] - Math.sin(giro) * l]
    const suo = sensori.find((q) => [0, 0.25, 0.5, 0.75, 1].some((k) => { const [x, z] = punta(p.gira, L * k); return Math.hypot(q.x - x, q.z - z) < 0.35 }))
    let mobile = null
    if (suo) { // si apre dalla parte che porta il bordo libero verso l'interno della casa
      const lontano = (ang) => { const [x, z] = punta(p.gira + ang, L); return Math.hypot(x - pianta.W / 2, z - pianta.D / 2) }
      mobile = anta(suo.id, g, p.perno[0], p.perno[1], lontano(1.15) < lontano(-1.15) ? 1.15 : -1.15)
      mobile.matrice = new THREE.Matrix4().makeTranslation(-p.perno[0], 0, -p.perno[1]).multiply(mt)
    }
    const s = (m, x0, x1, y0, y1, sp, z = 0) => pezzo(g, m, x1 - x0, sp, (x0 + x1) / 2, z, y0, y1, mobile ? { matrice: mobile.matrice, dove: mobile } : { matrice: mt })
    s(legno, 0, L, 0.008, A, 0.036)
    if (!p.liscia) for (const [y0, y1] of [[0.16, 0.86], [1.0, A - 0.14]]) for (const z of [-0.02, 0.02]) {
      const a = 0.12, b = L - 0.12, k = 0.022
      s(legno, a, b, y0, y0 + k, 0.012, z); s(legno, a, b, y1 - k, y1, 0.012, z); s(legno, a, a + k, y0 + k, y1 - k, 0.012, z); s(legno, b - k, b, y0 + k, y1 - k, 0.012, z)
    }
    for (const z of [-1, 1]) { s('ottone', L - 0.075, L - 0.04, 0.9, 1.1, 0.006, z * 0.021); s('ottone', L - 0.17, L - 0.05, 1.03, 1.048, 0.016, z * 0.055); s('ottone', L - 0.066, L - 0.05, 1.03, 1.048, 0.04, z * 0.038) }
  }

  for (const g of gruppi) {
    // per le ombre delle lampade il muro e' intero anche quando a schermo e' tagliato
    const lontana = tagliabile(new THREE.MeshDistanceMaterial(), { value: g.verso || g.mostra ? H : g.minimo })
    for (const [k, lista] of Object.entries(g.pezzi)) {
      const base = materiale(k), o = new THREE.Mesh(mergeGeometries(lista), tagliabile(base.clone(), g.taglio))
      o.castShadow = !base.transparent; o.receiveShadow = true
      o.frustumCulled = false
      o.customDistanceMaterial = lontana
      scena.add(o)
    }
  }

  for (const a of Object.values(ante)) {
    const gira = new THREE.Group()
    gira.position.set(a.x, 0, a.z)
    for (const [k, lista] of Object.entries(a.pezzi)) {
      const o = new THREE.Mesh(mergeGeometries(lista), tagliabile(materiale(k).clone(), a.taglio))
      o.receiveShadow = true; o.frustumCulled = false
      gira.add(o)
    }
    scena.add(gira)
    // aperta resta alta almeno 95 cm anche se il muro e' tagliato, altrimenti non si vedrebbe
    a.posa = () => { gira.rotation.y = a.v * a.angolo; a.taglio.value = Math.max(a.g.h, a.v * 0.95) }
    a.posa()
  }

  // basamento e pavimenti
  const pavimenti = []
  for (const [stanza, l] of Object.entries(pianta.locali)) for (const [x0, z0, x1, z1] of l.pavimenti) {
    const m = materiale(l.materiale === 'piastrelle' ? 'gres' : l.materiale), geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, 0.002, (z0 + z1) / 2)
    const p = geo.attributes.position, uv = geo.attributes.uv, passo = m.userData.passo ?? 1
    for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / passo, p.getZ(i) / passo)
    const o = new THREE.Mesh(geo, m)
    o.receiveShadow = true; o.userData.stanza = stanza
    scena.add(o); pavimenti.push(o)
  }
  return {
    gruppi, pavimenti, tapparelle, ante,
    altezza(g) { g.taglio.value = g.h; g.legati.forEach((o) => { o.visible = g.h > H * 0.8 }) },
  }
}
