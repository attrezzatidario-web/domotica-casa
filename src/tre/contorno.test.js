import { expect, test } from 'vitest'
import { area, battiscopa, contorno } from './contorno.js'

test('rettangoli accostati e sovrapposti danno un contorno solo', () => {
  const g = contorno([[0, 0, 4, 2], [0, 1, 2, 5], [-1, 0, 0, 5]])
  expect(g).toHaveLength(1)
  expect(g[0]).toHaveLength(6)
  expect(area(g[0])).toBeCloseTo(19)
})

test('un cortile chiuso resta un buco', () => {
  const giri = contorno([[0, 0, 3, 1], [0, 2, 3, 3], [0, 1, 1, 2], [2, 1, 3, 2]])
  expect(giri.map((g) => Math.round(area(g))).sort()).toEqual([-1, 9])
})

test('il battiscopa gira gli angoli sporgenti, salta le porte e non esce di casa', () => {
  const muri = [
    { asse: 'x', da: 2, a: 4, pos: 2, sp: 0.2, aperture: [] },
    { asse: 'z', da: 2.2, a: 5, pos: 2, sp: 0.2, aperture: [[3, 4, 0, 2.1]] },
  ]
  const pezzi = battiscopa({ muri, locali: { a: { pavimenti: [[0, 0, 4, 2], [0, 2, 2, 5]] } } })
  const c = (x, z) => pezzi.some(([a, b, d, e]) => x >= a && x <= d && z >= b && z <= e)
  expect(c(1.995, 1.995)).toBe(true) // l'angolo e' chiuso
  expect(c(1.995, 2.1)).toBe(true) // anche dove un muro finisce contro l'altro
  expect(c(1.995, 3.5)).toBe(false) // la porta resta libera
  expect(c(3, 2.205)).toBe(false) // niente dalla parte di fuori
})
