import { expect, test } from 'vitest'
import { comando, smartthings, sunto } from './smartthings.ts'

test('la lavatrice diventa poche voci', () => {
  const d = { deviceId: 'a', label: 'Lavasciuga', components: [{ capabilities: [{ id: 'washerOperatingState' }] }] }
  const s = { washerOperatingState: { machineState: { value: 'run' }, washerJobState: { value: 'rinse' }, completionTime: { value: '2026-12-31T10:00:00Z' } }, remoteControlStatus: { remoteControlEnabled: { value: 'true' } } }
  expect(sunto(d, s, true)).toEqual({ id: 'a', nome: 'Lavasciuga', online: true, tipo: 'lavatrice', macchina: 'run', fase: 'rinse', finisce: '2026-12-31T10:00:00Z', remoto: true })
  expect(sunto(d, {}, false)).toMatchObject({ macchina: null, finisce: null, remoto: false })
})

test('passano solo i comandi previsti', () => {
  expect(comando({ lavatrice: 'run' })).toMatchObject({ capability: 'washerOperatingState', command: 'setMachineState', arguments: ['run'] })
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
