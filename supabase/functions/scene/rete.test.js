import { expect, test } from 'vitest'
import { casaMuta, DOPO, segui } from './rete.ts'

const on = { online: true }, off = { online: false }
test('muta solo se tutti gli apparecchi tacciono', () => {
  expect(casaMuta([off, off])).toBe(true)
  expect(casaMuta([off, on])).toBe(false)
  expect(casaMuta([off])).toBe(null)
  expect(casaMuta(null)).toBe(null)
})
test('avvisa una volta dopo qualche minuto, e poi quando torna', () => {
  let r = segui({}, true, 1000)
  expect(r.avvisa).toBe(null)
  r = segui(r.stato, true, 1000 + DOPO)
  expect(r.avvisa).toBe('manca')
  r = segui(r.stato, true, 1000 + DOPO * 2)
  expect(r.avvisa).toBe(null)
  expect(segui(r.stato, false, 1000 + DOPO * 3)).toEqual({ stato: {}, avvisa: 'tornata' })
})
test('un buco breve o una lettura fallita non avvisano', () => {
  expect(segui({ dal: 1000 }, false, 2000)).toEqual({ stato: {}, avvisa: null })
  expect(segui({ dal: 1000 }, null, 1000 + DOPO)).toEqual({ stato: { dal: 1000 }, avvisa: null })
})
