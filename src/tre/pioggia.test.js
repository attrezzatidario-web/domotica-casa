import { expect, test } from 'vitest'
import { visibile } from './pioggia.js'

const stanze = [[0, 0, 4, 4]], muro = [-0.2, 0, 0, 4, 0.92], parapetto = [-1.5, 0, -1.36, 4, 0.96]
test('la pioggia non copre le stanze e non passa sopra il parapetto', () => {
  // si guarda da fuori, sopra il balcone: il parapetto copre il pavimento, le stanze restano asciutte
  const [da, a] = visibile(-0.8, 2, [-12, 9, 2], [muro, parapetto], stanze, 0.92)
  expect(da).toBeGreaterThan(0.3)
  expect(a).toBeLessThan(1.9)
  // dal lato opposto la casa e' davanti, ma il muro e' basso: si vede la parte alta, contro lo sfondo
  expect(visibile(-0.8, 2, [16, 9, 2], [muro, parapetto], stanze, 0.92)[1]).toBeCloseTo(1.9)
  expect(visibile(-0.8, 2, [-0.8, 20, 2.01], [muro, parapetto], stanze, 0.92)[0]).toBe(0)
})
