import { expect, test } from 'vitest'
import { dalMotore, daControllare, differenze, guardia, letture, nuovi, parola } from './regole.js'
const M = 60000, T = 1e12
const d = [
  { id: 'p', tipo: 'sensore', nome: 'Porta', ewelink: { id: 'e1', canale: null } },
  { id: 'l', tipo: 'luce', nome: 'Lampadario', tuya: { id: 't1', canale: 'switch_led' } },
  { id: 't', tipo: 'tapparella', nome: 'Tapparelle', ewelink: { id: 'e2', canale: 'setclose' }, corsa: { chiusa: 23, meta: 85, aperta: 100 } },
  { id: 'm', tipo: 'movimento', nome: 'Movimento', ewelink: { id: 'e3', canale: null } },
]
const ewelink = [{ id: 'e1', online: true, batteria: 90, canali: [{ canale: null, aperto: true }] }, { id: 'e2', online: true, canali: [{ canale: 'setclose', pos: 23 }] }, { id: 'e3', online: false, canali: [] }]

test('letture: in parole, senza inventare chi manca', () => {
  const l = letture(d, { ewelink })
  expect(l.p).toEqual({ online: true, batteria: 90, stato: 'Aperta' }); expect(l.t.stato).toBe('Chiusa'); expect(l.m.online).toBe(false); expect(l.l).toBeUndefined()
  expect(parola({ tipo: 'tapparella' }, { pos: 48 })).toBe('Al 50%')
})
test('differenze: solo i cambi veri, con l\'ora esatta dell\'apertura', () => {
  const opz = { adesso: T, visti: { p: T - 60 * M, m: T - 60 * M }, scattati: { p: T - 60 * M } }
  expect(differenze({}, { p: 'Aperta' }, d, opz)).toEqual([])
  expect(differenze({ l: 'Spenta', p: 'Chiusa' }, { l: 'Accesa', p: 'Chiusa' }, d, opz).map((e) => [e.nome, e.testo])).toEqual([['Lampadario', 'Accesa']])
  const e = differenze({ p: 'Chiusa' }, { p: 'Chiusa' }, d, { ...opz, scattati: { p: T - 90000, m: T - 5000 } })
  expect(e.map((x) => [x.nome, x.testo])).toEqual([['Porta', 'Aperta'], ['Porta', 'Chiusa'], ['Movimento', 'Movimento']]); expect(e[0].t).toBe(T - 90000)
  expect(differenze({ p: 'Aperta' }, { p: 'Chiusa' }, d, opz).map((x) => x.testo)).toEqual(['Chiusa'])
  // se non si conosce il punto di partenza non si racconta il passato
  expect(differenze({}, { p: 'Chiusa' }, d, { adesso: T, scattati: { p: T - M } })).toEqual([])
})
test('righe del motore e doppioni', () => {
  const r = dalMotore([{ t: T, testo: 'Vacanza: accendo Lampadario' }, { t: T, testo: 'Allarme inserito' }, { t: T - 1, testo: 'Scena: Notte' }], T - 1)
  expect(r.map((x) => [x.tipo, x.testo])).toEqual([['vacanza', 'Accendo Lampadario'], ['allarme', 'Inserito']])
  const acc = { t: T + 2 * M, tipo: 'luce', nome: 'Lampadario', testo: 'Accesa', dispositivo: 'l' }
  expect(nuovi([acc], r)).toEqual([])
  expect(nuovi([{ ...acc, nome: 'Lampadario 2' }], r)).toHaveLength(1)
  expect(nuovi([acc], [{ ...acc, t: T, testo: 'Accesa · 40%' }])).toEqual([])
  // accesa, spenta, riaccesa: la seconda accensione conta
  expect(nuovi([acc], [{ ...acc, t: T }, { ...acc, t: T + M, testo: 'Spenta' }])).toHaveLength(1)
})
test('guardia: avvisa dopo mezz\'ora una volta sola, di notte solo per l\'allarme', () => {
  const giu = { p: { online: false }, l: { online: false } }, o = (adesso, piu) => ({ adesso, giorno: true, ...piu })
  const a = guardia({}, giu, d, o(T)); expect(a.avvisi).toEqual([])
  const b = guardia(a.stato, giu, d, o(T + 31 * M)); expect(b.avvisi[0][0]).toBe('2 apparecchi non rispondono'); expect(b.eventi).toHaveLength(2)
  expect(guardia(b.stato, giu, d, o(T + 40 * M)).avvisi).toEqual([])
  expect(daControllare(b.stato, d, T + 31 * M).map((x) => x.x.id)).toEqual(['p', 'l'])
  const n = guardia(a.stato, giu, d, o(T + 31 * M, { giorno: false, subito: ['p'] })); expect(n.avvisi[0][0]).toBe('Porta non risponde')
  expect(guardia(n.stato, giu, d, o(T + 60 * M)).avvisi[0][0]).toBe('Lampadario non risponde')
  expect(guardia(a.stato, giu, d, o(T + 31 * M, { zitti: ['l', 'p'] })).avvisi).toEqual([])
  const c = guardia(b.stato, { p: { online: true }, l: { online: true } }, d, o(T + 50 * M)); expect(c.stato).toEqual({}); expect(c.eventi.map((e) => e.testo)).toEqual(['Di nuovo in linea', 'Di nuovo in linea'])
  expect(guardia(a.stato, {}, d, o(T + 5 * M)).stato).toEqual(a.stato) // non letti: resta com'era
})
test('batteria scarica: una volta, poi si azzera cambiandola', () => {
  const o = { adesso: T, giorno: true }, a = guardia({}, { p: { online: true, batteria: 12 } }, d, o)
  expect(a.avvisi).toEqual([['Batteria da cambiare', 'Porta (12%)']])
  expect(guardia(a.stato, { p: { online: true, batteria: 11 } }, d, o).avvisi).toEqual([])
  expect(guardia(a.stato, { p: { online: true, batteria: 100 } }, d, o).stato).toEqual({})
})
