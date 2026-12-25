import { expect, test } from 'vitest'
import { ewelink, firma } from './ewelink.ts'

test('firma come nell esempio ufficiale eWeLink', async () => {
  expect(await firma('ABC_123', 'abc')).toBe('v1+mfNY2ukxswM8sZOTg99srZsVnUVv9DGXeav1096M=')
})

const finta = (risposta) => {
  const viste = []
  const rete = async (url, o) => { viste.push({ url, ...o }); return Response.json(risposta) }
  return { viste, e: ewelink({ appid: 'A', segreto: 's', ritorno: 'https://x/f', rete }) }
}
const k = { regione: 'eu', at: 'T', rt: 'R', at_scade: '' }

test('comando a un canale e a un interruttore semplice', async () => {
  const { e, viste } = finta({ error: 0, data: {} })
  await e.comando(k, 'd1', 1, true)
  await e.comando(k, 'd2', null, false)
  expect(viste[0].url).toBe('https://eu-apia.coolkit.cc/v2/device/thing/status')
  expect(viste[0].headers.Authorization).toBe('Bearer T')
  expect(JSON.parse(viste[0].body)).toEqual({ type: 1, id: 'd1', params: { switches: [{ outlet: 1, switch: 'on' }] } })
  expect(JSON.parse(viste[1].body).params).toEqual({ switch: 'off' })
})

test('la firma copre esattamente il corpo inviato', async () => {
  const { e, viste } = finta({ error: 0, data: { accessToken: 'a', refreshToken: 'r', atExpiredTime: 1e12, rtExpiredTime: 1e12 } })
  expect((await e.primaChiave('c', 'eu')).at).toBe('a')
  expect(viste[0].headers.Authorization).toBe('Sign ' + (await firma(viste[0].body, 's')))
})

test('elenco dispositivi ed errori', async () => {
  const { e } = finta({ error: 0, data: { thingList: [{ itemType: 1, itemData: { deviceid: 'x', name: 'Presa', online: true, params: { switch: 'on' } } }, { itemType: 3, itemData: {} }] } })
  expect(await e.dispositivi(k)).toMatchObject([{ id: 'x', canali: [{ canale: null, on: true }] }])
  await expect(finta({ error: 401, msg: 'no' }).e.dispositivi(k)).rejects.toThrow('401')
  await expect(finta({}).e.dispositivi({ ...k, regione: 'evil.com/' })).rejects.toThrow('sconosciuta')
})

test('i sensori porta dicono aperto o chiuso e non sono interruttori', async () => {
  const s = (id, params) => ({ itemType: 1, itemData: { deviceid: id, name: id, online: true, params } })
  const { e } = finta({ error: 0, data: { thingList: [s('a', { lock: 1, battery: 90 }), s('b', { lock: 0 }), s('c', { lock: 0, switch: 'on' })] } })
  expect((await e.dispositivi(k)).map((d) => d.canali)).toEqual([[{ canale: null, aperto: true }], [{ canale: null, aperto: false }], [{ canale: null, on: true }]])
})
