import { expect, test } from 'vitest'
import { disponi, entra } from './segni.js'
const og = [{ id: 'clima', r: [150, 20, 230, 60] }, { id: 'porta', r: [90, 110, 100, 122] }, { id: 'l1', r: [95, 160, 115, 180] }, { id: 'l2', r: [105, 185, 125, 205] }]
const conf = { larg: 390, alt: 460, raggio: 17, vietati: og.map((o) => o.r) }
test('i comandi non coprono gli oggetti, non si toccano e restano nello schermo', () => {
  const s = [...disponi(og, conf).values()]
  for (const p of s) {
    for (const o of og) expect(entra(p.x, p.y, 17, o.r)).toBe(0)
    expect(p.x).toBeGreaterThan(17); expect(p.y).toBeGreaterThan(17); expect(p.x).toBeLessThan(373)
  }
  s.forEach((a, i) => s.slice(i + 1).forEach((b) => expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(38)))
})
test('un piccolo movimento non fa saltare i comandi', () => {
  const a = disponi(og, conf), b = disponi(og.map((o) => ({ ...o, r: o.r.map((v) => v + 2) })), { ...conf, vietati: og.map((o) => o.r.map((v) => v + 2)), prima: a })
  for (const [id, p] of a) expect(b.get(id).k).toBe(p.k)
})
