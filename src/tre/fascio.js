// La zona guardata da un sensore di movimento: un fascio leggero dall'apparecchio al pavimento.
// E' un disegno per far capire dove sta: l'ampiezza non e' misurata.
import * as THREE from 'three'

const SPICCHI = 40, SUOLO = 0.03

export function fascio([x, y, z], gira, W, D, RAGGIO = 1.15, gradi = 64) {
  const APERTURA = (gradi * Math.PI) / 180
  // i punti dell'arco, fermati prima dei muri di casa
  const arco = (quota) => Array.from({ length: SPICCHI + 1 }, (_, i) => {
    const a = gira + (i / SPICCHI - 0.5) * APERTURA, sx = Math.sin(a), sz = Math.cos(a)
    const muro = Math.min(RAGGIO, sx > 1e-6 ? (W - 0.05 - x) / sx : sx < -1e-6 ? (0.05 - x) / sx : RAGGIO, sz > 1e-6 ? (D - 0.05 - z) / sz : sz < -1e-6 ? (0.05 - z) / sz : RAGGIO)
    const r = Math.max(0, muro) * quota
    return [x + sx * r, SUOLO, z + sz * r]
  })
  const pos = [], col = []
  const punto = (p, alfa) => { pos.push(...p); col.push(1, 1, 1, alfa) }
  const piede = [x, SUOLO, z], fuori = arco(1)
  for (let i = 0; i < SPICCHI; i++) {
    punto(piede, 0.9); punto(fuori[i], 0.3); punto(fuori[i + 1], 0.3) // a terra
    punto([x, y, z], 0.75); punto(fuori[i], 0.05); punto(fuori[i + 1], 0.05) // il velo nell'aria
  }
  for (const i of [0, SPICCHI]) { punto([x, y, z], 0.9); punto(piede, 0.35); punto(fuori[i], 0.15) } // i due fianchi
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4))
  const base = { transparent: true, depthWrite: false, toneMapped: false }
  const velo = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ ...base, vertexColors: true, side: THREE.DoubleSide, forceSinglePass: true }))
  // le onde a terra, come quelle di un radar
  const righe = []
  for (const quota of [0.36, 0.68, 1]) { const a = arco(quota); for (let i = 0; i < SPICCHI; i++) righe.push(...a[i], ...a[i + 1]) }
  for (const i of [0, SPICCHI]) righe.push(...piede, ...fuori[i])
  const l = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(righe, 3))
  const onde = new THREE.LineSegments(l, new THREE.LineBasicMaterial(base))
  const radice = new THREE.Group()
  radice.add(velo, onde)
  velo.renderOrder = onde.renderOrder = 1
  const colora = (acceso) => {
    velo.material.color.set('#af52de'); onde.material.color.set('#8e2fc4')
    velo.material.opacity = acceso ? 0.62 : 0.26
    onde.material.opacity = acceso ? 0.95 : 0.45
  }
  colora(false)
  return { radice, colora, alto: y }
}
