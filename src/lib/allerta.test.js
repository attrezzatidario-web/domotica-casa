import { expect, test } from 'vitest'
import { dentroZona, leggiZona, livello, nomeUltimo, perGiorni } from '../../supabase/functions/scene/allerta.js'
import { muro, rischioMuffa } from '../../supabase/functions/scene/meteo.js'

const quadrato = { type: 'Polygon', coordinates: [[[12, 41], [13, 41], [13, 42], [12, 42], [12, 41]]] }

test('trova la zona e legge il colore', () => {
  expect(dentroZona({ lat: 41.5, lon: 12.5 }, quadrato)).toBe(true)
  expect(dentroZona({ lat: 43, lon: 12.5 }, quadrato)).toBe(false)
  const g = { features: [{ geometry: quadrato, properties: { 'Nome zona': 'Prova', 'Rappresentata nella mappa': 'Moderata per rischio temporali / ALLERTA ARANCIONE', 'Per rischio temporali': 'Moderata / ALLERTA ARANCIONE', 'Per rischio idraulico': 'NESSUNA ALLERTA' } }] }
  expect(leggiZona(g, { lat: 41.5, lon: 12.5 })).toEqual({ zona: 'Prova', livello: 2, rischi: ['temporali'] })
  expect(livello('Assenza di fenomeni significativi prevedibili / NESSUNA ALLERTA')).toBe(0)
  expect(nomeUltimo('xx20261228_1404_today.shpPK')).toBe('20261228_1404')
})

test('il bollettino di ieri vale per oggi', () => {
  const a = { bollettino: '20261228_1404', oggi: { livello: 0 }, domani: { livello: 1, zona: 'Prova', rischi: [] } }
  expect(perGiorni(a, Date.UTC(2026, 11, 28, 15)).map((v) => v.quando)).toEqual(['domani'])
  expect(perGiorni(a, Date.UTC(2026, 11, 29, 9)).map((v) => v.quando)).toEqual(['oggi'])
  expect(perGiorni(a, Date.UTC(2026, 11, 31, 9))).toEqual([])
})

test('muffa sui muri freddi', () => {
  expect(muro({ temp: 20, um: 65 }, 5).um).toBeGreaterThanOrEqual(80)
  expect(rischioMuffa({ temp: 20, um: 65 }, 5)).toBe(true)
  expect(rischioMuffa({ temp: 20, um: 50 }, 5)).toBe(false)
  expect(rischioMuffa({ temp: 20, um: 65 }, 18)).toBe(false)
})
