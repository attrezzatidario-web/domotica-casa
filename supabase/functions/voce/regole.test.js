import { expect, test } from 'vitest'
import { siDice } from './regole.js'
const voce = { bucato: true, pioggia: false }, base = { voce, tipo: 'bucato', fase: 'spento', ora: 15 }
test('parla solo se richiesto, di giorno e con qualcuno in casa', () => {
  expect(siDice(base)).toBe('si')
  expect(siDice({ ...base, tipo: 'pioggia' })).toBe('spento')
  expect(siDice({ ...base, tipo: 'altro', voce: { altro: true } })).toBe('spento')
  expect(siDice({ ...base, voce: undefined })).toBe('spento')
  for (const ora of [7, 22, 3]) expect(siDice({ ...base, ora })).not.toBe('si')
  expect(siDice({ ...base, ora: 8 })).toBe('si')
  expect(siDice({ ...base, fase: 'inserito' })).not.toBe('si')
})
