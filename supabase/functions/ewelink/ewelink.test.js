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
  await e.comando(k, 'd1', 1, { on: true })
  await e.comando(k, 'd2', null, { on: false })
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

test('la centralina dice firmware, segnale e quanti apparecchi Zigbee non rispondono', async () => {
  const cosa = (deviceid, uiid, online, params = {}) => ({ itemType: 1, itemData: { deviceid, name: deviceid, online, extra: { uiid }, params } })
  const [p] = await finta({ error: 0, data: { thingList: [cosa('p', 168, true, { fwVersion: '1.2.0', rssi: -51 }), cosa('a', 7003, true), cosa('b', 7056, false), cosa('c', 138, false)] } }).e.dispositivi(k)
  expect(p.canali).toEqual([{ canale: null, centralina: { firmware: '1.2.0', segnale: -51, collegati: 2, muti: 1 } }])
})
test('i sensori porta dicono aperto o chiuso e non sono interruttori', async () => {
  const s = (id, params) => ({ itemType: 1, itemData: { deviceid: id, name: id, online: true, params } })
  const { e } = finta({ error: 0, data: { thingList: [s('a', { lock: 1, battery: 90 }), s('b', { lock: 0 }), s('c', { lock: 0, switch: 'on' })] } })
  expect((await e.dispositivi(k)).map((d) => d.canali)).toEqual([[{ canale: null, aperto: true }], [{ canale: null, aperto: false }], [{ canale: null, on: true }]])
})

test('tapparelle: 0 chiusa e 100 aperta per ogni famiglia', async () => {
  const s = (id, params, uiid) => ({ itemType: 1, itemData: { deviceid: id, name: id, online: true, params, extra: { uiid } } })
  const { e, viste } = finta({ error: 0, data: { thingList: [
    s('a', { switch: 'on', setclose: 100 }), s('b', { curPercent: 30, curtainAction: 'open' }), s('c', { workMode: 2, currLocation: 70, motorTurn: 0, switches: [{ outlet: 0, switch: 'off' }] }),
    s('d', { workMode: 1, currLocation: 0, switches: [{ outlet: 0, switch: 'on' }, { outlet: 1, switch: 'off' }] }), s('e', { switches: [0, 1, 2, 3].map((outlet) => ({ outlet, switch: 'off' })) }, 138), s('f', { switch: 'on' }, 102),
  ] } })
  expect((await e.dispositivi(k)).map((d) => d.canali)).toEqual([
    [{ canale: 'setclose', pos: 0 }], [{ canale: 'curPercent', pos: 70 }], [{ canale: 'currLocation', pos: 70 }],
    [{ canale: 0, on: true }, { canale: 1, on: false }], [{ canale: 0, on: false }], [{ canale: null, aperto: true }],
  ])
  viste.length = 0
  for (const [c, pos] of [['setclose', 0], ['setclose', 'ferma'], ['curPercent', 40], ['curPercent', 100], ['currLocation', 40], ['percentageControl', 0]]) await e.comando(k, 'x', c, { pos })
  expect(viste.map((v) => JSON.parse(v.body).params)).toEqual([{ switch: 'off' }, { switch: 'pause' }, { openPercent: 60 }, { curtainAction: 'open' }, { location: 40 }, { electromotor: 2 }])
})

test('movimento e sirena si riconoscono e non sono interruttori', async () => {
  const s = (id, params) => ({ itemType: 1, itemData: { deviceid: id, name: id, online: true, params } })
  const { e } = finta({ error: 0, data: { thingList: [s('m', { human: 1, illumination: 17 }), s('n', { human: 0 }), s('s', { alarmType: 'x', startAlarm: true })] } })
  expect((await e.dispositivi(k)).map((d) => d.canali)).toEqual([[{ canale: null, movimento: true }], [{ canale: null, movimento: false }], [{ canale: null, sirena: true, suona: true }]])
})

test('il misuratore di consumo si legge in unita\' vere e non e\' un interruttore', async () => {
  const params = { power: 43, voltage: 23556, current: 2, dayKwh: 5, yesterdayKwh: 0, monthKwh: 5, totalKwh: 5, switches: [{ outlet: 0, switch: 'off' }], subDevRssi: -68, overload_00: { maxC: { en: 1, val: 1600 }, maxAP: { en: 0, val: 384000 } } }
  const { e } = finta({ error: 0, data: { thingList: [{ itemType: 1, itemData: { deviceid: 'm', name: 'm', online: true, extra: { uiid: 7054 }, params } }] } })
  const [{ canali }] = await e.dispositivi(k)
  expect(canali).toHaveLength(1)
  expect('on' in canali[0]).toBe(false)
  expect(canali[0].contatore).toMatchObject({ w: 0.43, v: 235.56, a: 0.02, oggi: 0.05, ieri: 0, segnale: -68, maxA: 16, maxW: null })
})

test('la batteria si legge dove c\'e\'', async () => {
  const s = (id, params) => ({ itemType: 1, itemData: { deviceid: id, name: id, online: true, params } })
  const { e } = finta({ error: 0, data: { thingList: [s('a', { lock: 0, battery: 87 }), s('b', { switch: 'on' })] } })
  const [a, b] = await e.dispositivi(k)
  expect([a.batteria, 'batteria' in b]).toEqual([87, false])
})

test('sirena: legge le impostazioni e non la fa mai suonare', async () => {
  const alarmSetting = { duration: 10, light: true, voice: true, volume: 0, alertSound: 'alarm9', test: false }
  const { e, viste } = finta({ error: 0, data: { thingList: [{ itemType: 1, itemData: { deviceid: 's', name: 's', online: true, params: { alarmType: 'none', startAlarm: true, powerExternalState: 'on', alarmSetting } } }] } })
  const impostazioni = { suono: true, luce: true, melodia: 'alarm9', volume: 0, durata: 10 }
  expect((await e.dispositivi(k))[0].canali).toEqual([{ canale: null, sirena: true, suona: false, corrente: true, impostazioni }])
  viste.length = 0
  await e.sirena(k, 's', { ...impostazioni, test: true })
  expect(JSON.parse(viste[0].body).params).toEqual({ alarmSetting })
  await e.sirena(k, 's', impostazioni, true)
  expect(JSON.parse(viste[1].body).params.alarmSetting.test).toBe(true)
})

test('termometri: valori in centesimi sui modelli nuovi, decimali sui vecchi', async () => {
  const cosa = (id, uiid, params) => ({ itemType: 1, itemData: { deviceid: id, name: id, online: true, extra: { uiid }, params } })
  const { e } = finta({ error: 0, data: { thingList: [cosa('a', 7052, { temperature: 2570, humidity: 4810, battery: 100 }), cosa('b', 7014, { temperature: '2210', humidity: '4600' }), cosa('c', 1770, { temperature: '19.5', humidity: '55' })] } })
  const [a, b, c] = await e.dispositivi(k)
  expect([a.canali[0].aria, b.canali[0].aria, c.canali[0].aria]).toEqual([{ temp: 25.7, um: 48.1 }, { temp: 22.1, um: 46 }, { temp: 19.5, um: 55 }])
})
