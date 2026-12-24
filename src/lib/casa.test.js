import { expect, test } from 'vitest'
import { applica, comandiScenario, descrivi, inverti, riepilogo, SCENARI, statoStanza } from './casa.js'

const d = (id, tipo, stato, stanza = 'soggiorno') => ({ id, nome: id, tipo, stanza, stato })
const casaEsempio = () => ({
  stanze: [{ id: 'soggiorno', nome: 'Soggiorno' }],
  dispositivi: [
    d('l1', 'luce', { on: true, lum: 80 }), d('l2', 'luce', { on: true, lum: 40 }),
    d('cl', 'clima', { on: true, target: 21, temp: 19.5, modo: 'Caldo' }), d('tp', 'tapparella', { pos: 50 }),
    d('p1', 'presa', { on: true }), d('e1', 'elettrodomestico', { on: true, fase: 'In funzione' }),
  ],
})

const scena = (id) => SCENARI.find((s) => s.id === id)
const trova = (c, id) => c.dispositivi.find((x) => x.id === id)

test('Esco spegne luci e clima, chiude le tapparelle, non tocca prese ed elettrodomestici', () => {
  const prima = casaEsempio()
  const dopo = applica(prima, comandiScenario(prima, scena('esco')))
  for (const x of dopo.dispositivi) {
    if (x.tipo === 'luce' || x.tipo === 'clima') expect(x.stato.on).toBe(false)
    if (x.tipo === 'tapparella') expect(x.stato.pos).toBe(0)
  }
  for (const id of ['p1', 'e1']) expect(trova(dopo, id)).toEqual(trova(prima, id))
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
  expect(descrivi(trova(c, 'cl'))).toBe('Caldo 21°')
  expect(descrivi(trova(c, 'tp'))).toBe('Aperta al 50%')
  expect(inverti(trova(c, 'tp'))).toEqual({ pos: 0 })
  expect(riepilogo(c)).toBe('2 luci accese, 1 clima acceso')
})

test('una stanza vuota non rompe nulla', () => {
  expect(statoStanza(casaEsempio(), 'nessuna')).toMatchObject({ accese: 0, chiarore: 0, apertura: null, temp: null })
})
