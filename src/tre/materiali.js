// Materiali della casa: si chiedono per nome, "ricetta:colore", oppure "#colore/ruvidita".
// Le trame sono disegnate qui, una volta sola, e condivise.
import * as THREE from 'three'

const memo = {}
export const una = (k, f) => (memo[k] ??= f())
const dado = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647

export function trama(l, h, disegna, dati) {
  const c = document.createElement('canvas')
  c.width = l; c.height = h
  disegna(c.getContext('2d'), l, h)
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  if (!dati) t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}
const grigio = (v, a = 1) => `rgba(${v},${v},${v},${a})`

// venatura neutra: la tinge il colore del legno
const venatura = () => una('venatura', () => trama(512, 1024, (g, L, A) => {
  const r = dado(7)
  g.fillStyle = grigio(232); g.fillRect(0, 0, L, A)
  for (let i = 0; i < 420; i++) {
    const x = r() * L, a = 2 + r() * 7, f = r() * 6.28, v = r() < 0.62 ? 150 + r() * 50 : 255
    g.strokeStyle = grigio(v | 0, 0.1 + r() * 0.22); g.lineWidth = 0.6 + r() * 2.2
    g.beginPath()
    for (let y = 0; y <= A; y += 32) g.lineTo(x + a * Math.sin((y / A) * 6.283 + f) + 2 * Math.sin((y / A) * 25.13 + f * 3), y)
    g.stroke()
  }
  for (let k = 0; k < 3; k++) { // fiammature
    const x = (k + 0.5) * L / 3 + (r() - 0.5) * 60, y = r() * A
    for (let i = 1; i < 9; i++) { g.strokeStyle = grigio(165, 0.16); g.lineWidth = 1.6; g.beginPath(); g.ellipse(x, y, i * 6, i * 34, 0, 0, 6.3); g.stroke() }
  }
}))
const ordito = () => una('ordito', () => trama(128, 128, (g) => {
  const r = dado(3)
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { g.fillStyle = grigio(((x + y) % 2 ? 205 : 120) + r() * 40 | 0); g.fillRect(x * 4, y * 4, 4, 4) }
}, true))
const pelo = (dati) => una('pelo' + !!dati, () => trama(512, 512, (g) => {
  const r = dado(11)
  g.fillStyle = grigio(dati ? 110 : 226); g.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 16000; i++) { g.strokeStyle = grigio((dati ? 60 : 196) + r() * (dati ? 190 : 59) | 0, 0.5); g.lineWidth = 1.4; const x = r() * 512, y = r() * 512, a = r() * 6.28; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 9, y + Math.sin(a) * 9); g.stroke() }
}, dati))
// pavimento a piastrelle, 4x4; "nuvole" sfuma ogni piastrella come nel cotto
const posa = (nome, toni, fuga, nuvole, seme) => ({
  map: una(nome, () => trama(1024, 1024, (g) => {
    const r = dado(seme)
    g.fillStyle = fuga; g.fillRect(0, 0, 1024, 1024)
    for (let i = 0; i < 16; i++) {
      const x = (i % 4) * 256 + 3, y = (i >> 2) * 256 + 3
      g.save(); g.beginPath(); g.roundRect(x, y, 250, 250, 5); g.clip()
      g.fillStyle = toni[(i * 3 + (i >> 2)) % toni.length]; g.fillRect(x, y, 250, 250)
      for (let k = 0; k < 26; k++) {
        const cx = x + r() * 250, cy = y + r() * 250, R = 30 + r() * 90, s = g.createRadialGradient(cx, cy, 0, cx, cy, R), c = nuvole[k % nuvole.length]
        s.addColorStop(0, `rgba(${c},.11)`); s.addColorStop(1, `rgba(${c},0)`)
        g.fillStyle = s; g.fillRect(x, y, 250, 250)
      }
      g.restore()
    }
  })),
  bumpMap: una('fughe', () => trama(512, 512, (g) => {
    g.fillStyle = grigio(40); g.fillRect(0, 0, 512, 512); g.filter = 'blur(1px)'; g.fillStyle = grigio(200)
    for (let i = 0; i < 16; i++) { g.beginPath(); g.roundRect((i % 4) * 128 + 2, (i >> 2) * 128 + 2, 124, 124, 4); g.fill() }
  }, true)),
})

// passo = metri coperti da una ripetizione della trama
const RICETTE = {
  intonaco: () => ({ color: '#f3efe8', roughness: 0.96 }),
  taglio: () => ({ color: '#4b4038', roughness: 0.9 }),
  basamento: () => ({ color: '#e9e2d8', roughness: 0.8 }),
  zoccolo: () => ({ color: '#c4a78a', roughness: 0.55 }),
  cotto: () => ({ ...posa('cotto', ['#d0b698', '#cab090', '#d6bea2', '#c6ab8b', '#d2b99c'], '#9c8872', ['238,216,190', '172,132,98', '206,168,132'], 5), bumpScale: 1.2, roughness: 0.42, passo: 1.32 }),
  gres: () => ({ ...posa('gres', ['#d8d2ca', '#d2cbc2', '#dcd6cf'], '#aca49a', ['240,236,230', '176,164,150'], 9), bumpScale: 1, roughness: 0.32, passo: 1.6 }),
  legno: (c = '#c08d55') => ({ color: c, map: venatura(), roughness: 0.5, passo: 0.9 }),
  opaco: (c = '#e9e0cf') => ({ color: c, roughness: 0.62 }),
  laccato: (c = '#cdc5ba') => ({ color: c, roughness: 0.38 }),
  tessuto: (c = '#e0d5c6') => ({ color: c, roughness: 1, bumpMap: ordito(), bumpScale: 0.7, passo: 0.1 }),
  pelo: (c = '#ddd3c4') => ({ color: c, map: pelo(), bumpMap: pelo(true), bumpScale: 3, roughness: 1, passo: 0.6 }),
  ceramica: () => ({ color: '#f8f7f4', roughness: 0.12 }),
  cromo: () => ({ color: '#d4d6d6', roughness: 0.16, metalness: 0.95 }),
  inox: () => ({ color: '#b9b9b6', roughness: 0.34, metalness: 0.85 }),
  velluto: (c = '#dccfbd') => ({ color: c, roughness: 0.86 }),
  ottone: () => ({ color: '#c39a57', roughness: 0.28, metalness: 0.9 }),
  ferro: () => ({ color: '#1d1c1c', roughness: 0.5, metalness: 0.3 }),
  schermo: () => ({ color: '#08090a', roughness: 0.12, metalness: 0.2 }),
  vetronero: () => ({ color: '#0c0d0e', roughness: 0.08, metalness: 0.1 }),
  specchio: () => ({ color: '#dfe6e8', roughness: 0.04, metalness: 1 }),
  vetro: () => ({ color: '#bcd3d8', transparent: true, opacity: 0.24, roughness: 0.05, metalness: 0, depthWrite: false, side: THREE.DoubleSide }),
  satinato: () => ({ color: '#e4ebe8', transparent: true, opacity: 0.5, roughness: 0.55, depthWrite: false, side: THREE.DoubleSide }),
}
// nomi usati dalle piante gia' salvate
const VECCHI = { infisso: 'laccato:#f6f4ef', bianco: 'laccato:#f8f6f2', lino: 'tessuto:#eee8df', acciaio: 'inox', stoffa: 'tessuto:#8f9d98', scuro: 'ferro', tappeto: 'pelo', verde: '#14917f/0.6' }

export const materiale = (chiave) => una('m:' + chiave, () => {
  if (VECCHI[chiave]) return materiale(VECCHI[chiave])
  const [nome, colore] = chiave.split(':')
  const { passo, ...voci } = nome[0] === '#' ? { color: nome.split('/')[0], roughness: +(nome.split('/')[1] ?? 0.75) } : (RICETTE[nome] ?? RICETTE.laccato)(colore)
  const m = new THREE.MeshStandardMaterial(voci)
  if (passo) m.userData.passo = passo
  return m
})

// Coordinate della trama a misura reale: la vena corre lungo il lato piu' lungo del pezzo.
export function stendi(geo, passo) {
  geo.computeBoundingBox()
  const { min, max } = geo.boundingBox, lati = [max.x - min.x, max.y - min.y, max.z - min.z]
  const L = lati.indexOf(Math.max(...lati)), p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2)
  const c = (i, k) => p.array[i * 3 + k]
  for (let i = 0; i < p.count; i++) {
    const a = [0, 1, 2].map((k) => Math.abs(n.array[i * 3 + k])), f = a.indexOf(Math.max(...a))
    const v = f === L ? (L + 1) % 3 : L, u = 3 - f - v
    uv[i * 2] = c(i, u) / passo + 0.37 * lati[0]; uv[i * 2 + 1] = c(i, v) / passo + 0.61 * lati[2]
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
}
