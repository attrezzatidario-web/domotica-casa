import { expect, test } from 'vitest'
import { area, contorno } from './contorno.js'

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
