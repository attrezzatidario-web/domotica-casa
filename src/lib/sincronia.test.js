import { expect, test } from 'vitest'
import { creaSincronia, uguale, unisci } from './sincronia.js'

const casa = () => ({ versione: 3, pianta: { a: 1 }, stanze: [{ id: 's', nome: 'S' }], dispositivi: [{ id: 'l1', tipo: 'luce', app: 'Da collegare', stato: { on: false, lum: 45 } }, { id: 'l2', tipo: 'luce', stato: { on: false, lum: 100 } }] })
const con = (c, id, p) => ({ ...c, dispositivi: c.dispositivi.map((x) => (x.id === id ? { ...x, ...p, stato: { ...x.stato, ...p.stato } } : x)) })

test('unire: valgono le modifiche di tutti, la pianta e\' quella del server', () => {
  const base = casa(), loro = { ...con(base, 'l1', { app: 'SmartLife', tuya: { id: 'x' } }), pianta: { a: 2 } }
  loro.dispositivi.push({ id: 'nuovo', tipo: 'luce', stato: { on: false } })
  const mio = con(con(base, 'l1', { stato: { on: true } }), 'l2', { stato: { lum: 10 } })
  const r = unisci(base, mio, loro)
  expect(r.pianta).toEqual({ a: 2 })
  expect(r.dispositivi[0]).toEqual({ id: 'l1', tipo: 'luce', app: 'SmartLife', tuya: { id: 'x' }, stato: { on: true, lum: 45 } })
  expect(r.dispositivi[1].stato).toEqual({ on: false, lum: 10 })
  expect(r.dispositivi[2].id).toBe('nuovo')
  // eliminare e aggiungere
  expect(unisci(base, { ...base, dispositivi: [base.dispositivi[0], { id: 'mio', stato: {} }] }, loro).dispositivi.map((x) => x.id)).toEqual(['l1', 'nuovo', 'mio'])
  expect(uguale({ a: 1, b: 2 }, { b: 2, a: 1 })).toBe(true)
})

test('un telefono rimasto indietro non cancella quello che ha fatto l\'altro', async () => {
  const server = { dati: casa(), versione: '2026-01-01T00:00:00.000Z' }
  let ora = 0
  const telefono = () => {
    let c = null
    const s = creaSincronia({
      leggi: async () => structuredClone(server), attuale: () => c, imposta: (f) => { c = f(c) }, pausa: async () => {},
      scrivi: async (dati, _, conosciuta) => { if (conosciuta !== server.versione) return null; server.dati = structuredClone(dati); server.versione = new Date(1.9e12 + ++ora).toISOString(); return server.versione },
    })
    c = structuredClone(server.dati); s.parti(structuredClone(server.dati), server.versione)
    return { s, fai: (f) => { c = f(c) }, get casa() { return c } }
  }
  const a = telefono(), b = telefono()
  a.fai((c) => { const n = con(c, 'l1', { app: 'SmartLife', tuya: { id: 'x' } }); return { ...n, dispositivi: [...n.dispositivi, { id: 'salotto', tipo: 'luce', stato: { on: false } }] } })
  expect(await a.s.salva()).toBe(true)
  b.fai((c) => con(c, 'l1', { stato: { on: true } })) // b non ha ricevuto nulla
  expect(await b.s.salva()).toBe(true)
  expect(server.dati.dispositivi).toHaveLength(3)
  expect(server.dati.dispositivi[0]).toMatchObject({ app: 'SmartLife', tuya: { id: 'x' }, stato: { on: true } })
  expect(uguale(b.casa, server.dati)).toBe(true)
  a.s.arriva(structuredClone(server.dati), server.versione)
  expect(uguale(a.casa, server.dati)).toBe(true)
  expect(a.s.daSalvare(a.casa)).toBe(false)
})
