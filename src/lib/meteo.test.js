import { expect, test } from 'vitest'
import { acqua, benessere, consigli, daAvvisare, previsioni, rugiada, scarto } from '../../supabase/functions/scene/meteo.js'

const adesso = Date.UTC(2026, 11, 28, 12)
const risposta = (piove = false) => ({
  current: { temperature_2m: 8, relative_humidity_2m: 60, apparent_temperature: 6, weather_code: 3, wind_speed_10m: 5, is_day: 1 },
  hourly: { time: [0, 1, 2, 3, 4].map((i) => adesso / 1000 + i * 3600), temperature_2m: [8, 8, 7, 1, 6], relative_humidity_2m: [60, 60, 60, 60, 60], precipitation_probability: [0, piove ? 80 : 0, 0, 0, 0], precipitation: [0, 0, 0, 0, 0], weather_code: [3, 61, 3, 3, 3] },
  daily: { time: [adesso / 1000 - 43200], weather_code: [3], temperature_2m_max: [11], temperature_2m_min: [1], precipitation_probability_max: [80], sunrise: [adesso / 1000 - 18000], sunset: [adesso / 1000 + 14000] },
})

test('legge le previsioni', () => {
  const p = previsioni(risposta(), adesso)
  expect([p.ora.temp, p.ore.length, p.giorni[0].max]).toEqual([8, 5, 11])
  expect(previsioni({}, adesso)).toBe(null)
})

test('fisica dell\'aria', () => {
  expect(acqua(20, 50)).toBeCloseTo(8.6, 0)
  expect(rugiada(20, 50)).toBeCloseTo(9.3, 0)
  expect(benessere({ temp: 21, um: 50 }).testo).toBe('Ideale')
  expect(benessere({ temp: 21, um: 75 }).livello).toBe(2)
})

test('pioggia con finestre aperte e stanza umida', () => {
  const prev = previsioni(risposta(true), adesso)
  const c = consigli({ prev, adesso, aperte: ['Finestra bagno'], stanze: [{ id: 'b', nome: 'Bagno', temp: 21, um: 78 }] })
  expect(c.map((x) => x.id)).toEqual(['pioggia', 'umido-b', 'gelo'])
  expect(c[1].testo).toContain('apri 10 minuti') // piove tra un'ora: si fa ancora in tempo
  const ora = consigli({ prev, adesso: adesso + 3600000, stanze: [{ id: 'b', nome: 'Bagno', temp: 21, um: 78 }] })
  expect(ora[0].testo).toContain('Aprire non aiuta') // sta piovendo
})

test('consiglia di aprire solo se fuori l\'aria e\' piu\' secca', () => {
  const prev = previsioni(risposta(), adesso)
  const c = consigli({ prev, adesso, stanze: [{ id: 'c', nome: 'Camera', temp: 20, um: 68 }], fuori: { temp: 8, um: 70 } })
  expect(c.find((x) => x.id === 'umido-c').testo).toContain('apri 10 minuti')
})

test('scarto del balcone e avvisi senza ripetizioni', () => {
  const letture = Array.from({ length: 8 }, () => ({ fuori: { temp: 9.5 }, prev: { temp: 8 } }))
  expect(scarto(letture)).toBe(1.5)
  expect(scarto(letture.slice(1))).toBe(null)
  const l = [{ id: 'pioggia', urgente: true }, { id: 'secco' }]
  expect(daAvvisare(l, {}, adesso, 13)).toHaveLength(1)
  expect(daAvvisare(l, { pioggia: adesso - 3600000 }, adesso, 13)).toHaveLength(0)
  expect(daAvvisare(l, {}, adesso, 23)).toHaveLength(0)
})
