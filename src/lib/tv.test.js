import { expect, test } from 'vitest'
import { comando, inLinea, statoTv } from '../../supabase/functions/tv/comandi.js'

test('passano solo i comandi previsti', () => {
  expect(comando({ tipo: 'tasto', tasto: 'KEY_UP' })).toEqual({ tipo: 'tasto', tasto: 'KEY_UP' })
  expect(comando({ tipo: 'volume', valore: 12 })).toEqual({ tipo: 'volume', valore: 12 })
  expect(comando({ tipo: 'spegni', altro: 1 })).toEqual({ tipo: 'spegni' })
  for (const c of [null, {}, { tipo: 'tasto', tasto: 'KEY_FACTORY' }, { tipo: 'volume', valore: 101 }, { tipo: 'volume', valore: '5' }]) expect(comando(c)).toBeNull()
})

test('lo stato della TV si ripulisce e scade', () => {
  expect(statoTv({ accesa: 'si', volume: 500, app: 'x'.repeat(80) })).toEqual({ accesa: false, volume: null, app: 'x'.repeat(30), errore: null })
  const ora = Date.parse('2026-12-29T20:00:00Z')
  expect(inLinea('2026-12-29T19:59:30Z', ora)).toBe(true)
  expect(inLinea('2026-12-29T19:58:00Z', ora)).toBe(false)
  expect(inLinea(null, ora)).toBe(false)
})
