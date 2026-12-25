import { expect, test } from 'vitest'
import { comandiLuminosita, firma, leggi, tuya } from './tuya.ts'

const es = { id: '1KAD46OrT9HafiKdsXeg', segreto: '4OHBOnWOqaEC1mWXOpVL3yV50s0qGSRC', t: '1588925778000', nonce: '5138cc3a9033d69856923fd07b491173', metodo: 'GET', intestazioni: 'area_id:29a33e8796834b1efa6\ncall_id:8afdb70ab2ed11eb85290242ac130003\n' }

test('firme come negli esempi ufficiali Tuya', async () => {
  expect(await firma({ ...es, via: '/v1.0/token?grant_type=1' })).toBe('9E48A3E93B302EEECC803C7241985D0A34EB944F40FB573C7B5C2A82158AF13E')
  expect(await firma({ ...es, token: '3f4eda2bdec17232f67c0b188af3eec1', via: '/v2.0/apps/schema/users?page_no=1&page_size=50' })).toBe('AE4481C692AA80B25F3A7E12C3A5FD9BBF6251539DD78E565A1A72A508A88784')
})

const bianca = [{ code: 'switch_led', value: true }, { code: 'work_mode', value: 'white' }, { code: 'bright_value_v2', value: 1000 }]
const rossa = [{ code: 'switch_led', value: true }, { code: 'work_mode', value: 'colour' }, { code: 'bright_value_v2', value: 10 }, { code: 'colour_data_v2', value: '{"h":0,"s":1000,"v":505}' }]

test('legge e regola la luminosita, anche quando la lampada e colorata', () => {
  expect(leggi(bianca)).toEqual([{ canale: 'switch_led', tipo: 'luce', on: true, lum: 100 }])
  expect(leggi(rossa)[0].lum).toBe(51)
  expect(comandiLuminosita(bianca, 1)).toEqual([{ code: 'bright_value_v2', value: 10 }])
  expect(comandiLuminosita(rossa, 100)).toEqual([{ code: 'colour_data_v2', value: { h: 0, s: 1000, v: 1000 } }])
  expect(leggi([{ code: 'switch_1', value: false }, { code: 'countdown_1', value: 0 }])).toEqual([{ canale: 'switch_1', tipo: 'presa', on: false }])
})

test('prende il gettone una volta, lo rinnova se scade e spiega gli errori', async () => {
  const viste = []; let scaduto = true
  const rete = async (url, o) => {
    viste.push([o.method, url.replace('https://openapi.tuyaeu.com', ''), o.body])
    if (url.includes('/token')) return Response.json({ success: true, result: { access_token: 'T', expire_time: 7200 } })
    if (scaduto) { scaduto = false; return Response.json({ success: false, code: 1010, msg: 'token invalid' }) }
    return Response.json({ success: true, result: true })
  }
  const t = tuya({ id: 'a', segreto: 'b', rete })
  await t.comando('lamp1', 'switch_led', { on: false })
  await t.comando('lamp1', 'switch_led', { on: true })
  expect(viste.filter((v) => v[1].includes('/token'))).toHaveLength(2)
  expect(viste.at(-1)).toEqual(['POST', '/v1.0/iot-03/devices/lamp1/commands', '{"commands":[{"code":"switch_led","value":true}]}'])
  const fermo = tuya({ id: 'a', segreto: 'b', rete: async () => Response.json({ success: false, code: 28841002 }) })
  await expect(fermo.dispositivi()).rejects.toThrow('scaduta')
})
