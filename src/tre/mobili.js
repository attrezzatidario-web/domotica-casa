// Mobili modellati: ognuno restituisce un gruppo appoggiato a terra, rivolto verso +z.
import * as THREE from 'three'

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
}
