import { expect, test } from 'vitest'
import { applica, comandiScenario, descrivi, inverti, riepilogo, SCENARI, statoStanza } from './casa.js'
import { casaEsempio } from './esempio.js'

const scena = (id) => SCENARI.find((s) => s.id === id)
const trova = (c, id) => c.dispositivi.find((x) => x.id === id)

test('Esco spegne luci e clima, chiude le tapparelle, non tocca prese ed elettrodomestici', () => {
  const prima = casaEsempio()
  const dopo = applica(prima, comandiScenario(prima, scena('esco')))
  for (const x of dopo.dispositivi) {
    if (x.tipo === 'luce' || x.tipo === 'clima') expect(x.stato.on).toBe(false)
    if (x.tipo === 'tapparella') expect(x.stato.pos).toBe(0)
  }
  expect(trova(dopo, 'p1')).toEqual(trova(prima, 'p1'))
  expect(trova(dopo, 'e1')).toEqual(trova(prima, 'e1'))
  expect(comandiScenario(dopo, scena('esco'))).toEqual([])
})

test('annullare uno scenario riporta tutto a prima', () => {
  const prima = casaEsempio()
  const comandi = comandiScenario(prima, scena('notte'))
  const indietro = comandi.map(({ id }) => ({ id, patch: trova(prima, id).stato }))
  expect(applica(applica(prima, comandi), indietro)).toEqual(prima)
})

test('testi e comando rapido', () => {
  const c = casaEsempio()
  expect(descrivi(trova(c, 'c1'))).toBe('Caldo 21°')
  expect(descrivi(trova(c, 't1'))).toBe('Aperta al 60%')
  expect(inverti(trova(c, 't1'))).toEqual({ pos: 0 })
  expect(riepilogo(c)).toBe('1 luce accesa, 1 clima acceso')
})

test('una stanza vuota non rompe nulla', () => {
  expect(statoStanza(casaEsempio(), 'nessuna')).toMatchObject({ accese: 0, chiarore: 0, apertura: null, temp: null })
})
