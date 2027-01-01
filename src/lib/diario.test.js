import { expect, test } from 'vitest'
import { riga } from './diario.js'
import { manopola } from './casa.js'
test('diario: cosa si scrive per un comando', () => {
  const l = { id: 'l', tipo: 'luce', nome: 'Lampada' }
  expect(riga(l, { on: false, lum: 40 }, { on: true, lum: 40 }).testo).toBe('Accesa · 40%')
  expect(riga(l, { on: true, lum: 40 }, { on: false, lum: 40 }).testo).toBe('Spenta')
  expect(riga(l, { on: true, lum: 40 }, { on: true, lum: 40 })).toBe(null)
  expect(riga({ ...l, tipo: 'clima' }, { on: true, target: 20 }, { on: true, target: 21, modo: 'Caldo' }).testo).toBe('Acceso · 21°')
  expect(riga({ ...l, tipo: 'sirena' }, {}, { impostazioni: {} })).toBe(null)
})
test('manopola: cosa si regola tenendo premuto', () => {
  const l = manopola({ tipo: 'luce', stato: { on: true, lum: 40 } })
  expect(l.v).toBe(40); expect(l.patch(0)).toEqual({ on: false }); expect(l.patch(70)).toEqual({ on: true, lum: 70 })
  expect(manopola({ tipo: 'luce', stato: { on: false, lum: 40 } }).v).toBe(0)
  expect(manopola({ tipo: 'luce', stato: { on: true } })).toBe(null)
  expect(manopola({ tipo: 'tapparella', stato: { pos: 50 } }).patch(100)).toEqual({ pos: 100 })
  expect(manopola({ tipo: 'clima', stato: { on: true, modo: 'Caldo', target: 21 } })).toMatchObject({ min: 16, max: 30, v: 21 })
  expect(manopola({ tipo: 'sensore', stato: { aperto: true } })).toBe(null)
})
