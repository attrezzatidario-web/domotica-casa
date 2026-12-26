import { expect, test } from 'vitest'
import { buio } from './sole.js'

test('buio di notte, chiaro a mezzogiorno, in mezzo al tramonto', () => {
  expect(buio(new Date('2026-12-26T11:00:00Z'))).toBe(0)
  expect(buio(new Date('2026-12-26T19:00:00Z'))).toBe(1)
  const tramonto = buio(new Date('2026-12-26T15:40:00Z'))
  expect(tramonto).toBeGreaterThan(0.2); expect(tramonto).toBeLessThan(0.8)
  expect(buio(new Date('2026-06-21T17:00:00Z'))).toBeLessThan(0.1) // d'estate alle 19 e' ancora giorno
})
