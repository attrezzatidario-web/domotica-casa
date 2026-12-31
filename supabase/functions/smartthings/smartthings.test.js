import { expect, test } from 'vitest'
import { comando, smartthings, sunto } from './smartthings.ts'

test('si riconosce la lavatrice', () => {
  expect(sunto({ deviceId: 'a', label: 'L', components: [{ capabilities: [{ id: 'washerOperatingState' }] }] }, {}, true)).toEqual({ id: 'a', nome: 'L', online: true, tipo: 'lavatrice' })
})

test('passano solo i comandi previsti', () => {
  expect(comando({ lavatrice: 'pause' })).toMatchObject({ capability: 'samsungce.washerOperatingState', command: 'pause' })
  expect(comando({ volume: 12 })).toMatchObject({ command: 'setVolume', arguments: [12] })
  expect(comando({ tasto: 'HOME' })).toMatchObject({ capability: 'samsungvd.remoteControl', arguments: ['HOME', 'PRESS_AND_RELEASED'] })
  expect(comando({ tasto: 'VOLUP' })).toMatchObject({ capability: 'audioVolume', command: 'volumeUp', arguments: [] })
  expect(comando({ sorgente: 'HDMI2' })).toMatchObject({ command: 'setInputSource', arguments: ['HDMI2'] })
  for (const c of [null, {}, { lavatrice: 'x' }, { volume: 101 }, { tasto: 'POWER_X' }, { sorgente: 'a b' }, { capability: 'lock' }]) expect(comando(c)).toBeNull()
})

test('accesso e rinnovo seguono la guida SmartThings', async () => {
  let visto
  const st = smartthings({ id: 'io', segreto: 's', ritorno: 'https://x/y', rete: async (u, o) => { visto = [u, o]; return Response.json({ access_token: 'A', refresh_token: 'R', expires_in: 100 }) } })
  const pagina = new URL(st.paginaAccesso('zz'))
  expect(pagina.search).toContain('%20')
  expect(pagina.searchParams.get('scope')).toBe('r:devices:* x:devices:*')
  expect(await st.rinnova('vecchio')).toMatchObject({ at: 'A', rt: 'R' })
  expect(visto[1].headers.Authorization).toBe('Basic ' + btoa('io:s'))
  expect(Object.fromEntries(visto[1].body)).toEqual({ grant_type: 'refresh_token', refresh_token: 'vecchio', client_id: 'io' })
})
