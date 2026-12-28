import { expect, test } from 'vitest'
import { inFascia } from '../../supabase/functions/scene/fascia.js'
import { sceneDelSensore, VUOTE } from '../../supabase/functions/scene/motore.ts'

const t = (s) => Date.parse(s + '+01:00') // il 28/12/2026 e' un lunedi'
const notte = { dalle: '22:00', alle: '06:00', giorni: [1] }

test('dentro, fuori e a cavallo della mezzanotte', () => {
  expect(inFascia(notte, t('2026-12-28T23:00:00'))).toBe(true)
  expect(inFascia(notte, t('2026-12-29T05:59:00'))).toBe(true) // martedi' mattina: e' ancora la notte di lunedi'
  expect(inFascia(notte, t('2026-12-29T06:00:00'))).toBe(false)
  expect(inFascia(notte, t('2026-12-28T05:00:00'))).toBe(false) // questa e' la notte di domenica
  expect(inFascia({ ...notte, tranne: true }, t('2026-12-28T23:00:00'))).toBe(false)
  expect(inFascia({ ...notte, tranne: true }, t('2026-12-28T12:00:00'))).toBe(true)
  expect(inFascia(undefined, t('2026-12-28T12:00:00'))).toBe(true)
})

test('il sensore avvia la scena solo nella sua fascia', () => {
  const r = { ...VUOTE, scene: [{ id: 's', attiva: true, quando: { tipo: 'sensore', id: 'x' }, fascia: notte, azioni: [] }] }
  expect(sceneDelSensore(r, 'x', { fase: 'spento' }, t('2026-12-28T23:00:00'))).toHaveLength(1)
  expect(sceneDelSensore(r, 'x', { fase: 'spento' }, t('2026-12-28T12:00:00'))).toHaveLength(0)
})
