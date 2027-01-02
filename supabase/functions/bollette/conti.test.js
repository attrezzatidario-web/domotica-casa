import { expect, test } from 'vitest'
import { analisi, aVoce, buono, componi, divisa, perAlexa, perKwh } from './conti.js'
const c = (importo, gruppo) => ({ nome: 'x', importo, gruppo, tipo: 'consumo' }), f = (importo, gruppo) => ({ ...c(importo, gruppo), tipo: 'fissa' })
// numeri inventati, con la stessa struttura di una bolletta vera
const A = componi({ fornitore: 'Prova', emessa: '2026-12-07', dal: '2026-10-01', al: '2026-11-30', mesi: [{ mese: '2026-10', kwh: 100 }, { mese: '2026-11', kwh: 100 }], voci: [c(30, 'energia'), c(10, 'rete'), c(10, 'oneri'), f(20, 'energia'), f(10, 'rete')], iva: 8, totale: 88, pagare: 88 })
const B = componi({ dal: '2026-08-25', al: '2026-09-30', mesi: [{ mese: '2026-08', kwh: 20 }, { mese: '2026-09', kwh: 80 }], voci: [c(25, 'energia'), f(15, 'rete'), { nome: 'Deposito', importo: 15, tipo: 'una_tantum', gruppo: 'altro' }], iva: 4, totale: 59, canone: 27, pagare: 86 })
const energia = { bollette: [B, A] }, adesso = Date.parse('2027-01-02T11:00:00Z')
test('una bolletta si ricompone e i conti tornano', () => {
  expect(A).toMatchObject({ kwh: 200, consumo: 50, fissa: 30, energia: 50, rete: 20, oneri: 10, torna: true }); expect(B.torna).toBe(true)
  expect(perKwh(A)).toBe(0.275); expect(divisa(A)).toEqual({ consumo: 55, fissa: 33 })
  expect(componi({ ...A, mesi: A.mesi, voci: [c(50, 'energia')], iva: 8, totale: 88, pagare: 88 }).torna).toBe(false)
  expect(componi({ dal: 'boh', al: '2026-11-30', totale: 5 })).toBe(null)
})
test('analisi: giorno tipico, spesa finora, mesi', () => {
  const a = analisi(energia, adesso)
  expect(a.ultima.id).toBe(A.id); expect(a.giorno.totale).toBeCloseTo(88 / 61); expect(a.passati).toBe(33); expect(a.daQuando).toBe('2026-12-01'); expect(a.finora).toBeCloseTo(33 * 88 / 61, 1)
  expect(a.mesi.map((m) => [m.mese, m.parziale])).toEqual([['2026-08', true], ['2026-09', false], ['2026-10', false], ['2026-11', false]])
  const due = analisi({ bollette: [{ ...B, al: '2026-09-15' }, { ...A, dal: '2026-09-16', mesi: [{ mese: '2026-09', kwh: 10 }] }] }, adesso).mesi
  expect(due.map((m) => [m.mese, m.kwh, m.parziale])).toEqual([['2026-08', 20, true], ['2026-09', 90, false]])
  expect(analisi({}, adesso)).toBe(null)
})
test('per Alexa: misurato e stimato restano separati', () => {
  const t = perAlexa(energia, { stato: { oggi: 1, mese: 4 } }, [{ giorno: '2027-01-01', kwh: 4 }], adesso).join('\n')
  expect(t).toContain('MISURATO, solo la lavatrice: oggi 1 kWh, cioè 28 centesimi; ieri 4 kWh, cioè un euro e 10; questo mese 4 kWh')
  expect(t).toContain('STIMA di tutta la casa'); expect(t).toContain('circa 48 euro')
  expect(perAlexa({}, null, [], adesso)[0]).toContain('non noto')
})
test('cifre a voce e mezzanotte', () => {
  expect([0.02, 1.53, 2, 0.01, 0.001, 51.2].map(aVoce)).toEqual(['2 centesimi', 'un euro e 53', '2 euro', 'un centesimo', 'meno di un centesimo', '51 euro e 20'])
  expect(buono(4.6, 4.59, 5)).toBe(false); expect(buono(0.01, 4.59, 5)).toBe(true); expect(buono(5, 4.59, 600)).toBe(true); expect(buono(undefined, 1, 600)).toBe(false)
})
