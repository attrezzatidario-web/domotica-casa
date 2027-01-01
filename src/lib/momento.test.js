import { expect, test } from 'vitest'
import { momento } from './momento.js'
import { riga } from './diario.js'
import { manopola } from './casa.js'
const t = (s) => Date.parse(`2027-01-01T${s}:00+01:00`)
const meteo = (codice) => ({ ora: { codice }, giorni: [{ alba: t('07:37'), tramonto: t('16:50') }] })
test('la luce segue ora e tempo', () => {
  expect(momento(t('12:00'), meteo(0))).toMatchObject({ fase: 'giorno', tempo: 'sereno' })
  expect(momento(t('07:40'), meteo(3))).toMatchObject({ fase: 'alba', tempo: 'nuvole' })
  expect(momento(t('16:30'), meteo(61))).toMatchObject({ fase: 'tramonto', tempo: 'pioggia' })
  for (const o of ['23:00', '02:00']) expect(momento(t(o), meteo(0)).fase).toBe('notte')
  expect(momento(t('12:00')).fase).toBe('giorno'); expect(momento(t('20:00')).fase).toBe('notte')
  expect(momento(t('12:13'), meteo(0)).x).toBe(50); expect(momento(t('23:00'), meteo(0)).x).toBeLessThan(momento(t('05:00'), meteo(0)).x)
})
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
