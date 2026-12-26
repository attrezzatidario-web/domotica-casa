import { expect, it } from 'vitest'
import { indirizzoTv, ipDiCasa, tasto } from './tv.js'

it('indirizzo e tasti della TV', () => {
  expect(indirizzoTv('192.168.0.2', '5')).toContain('wss://192.168.0.2:8002/api/v2/')
  expect(indirizzoTv('192.168.0.2', '5')).toContain('&token=5')
  expect(JSON.parse(tasto('KEY_MUTE')).params.DataOfCmd).toBe('KEY_MUTE')
  expect(ipDiCasa('192.168.0.2')).toBe(true)
  expect(ipDiCasa('8.8.8.8')).toBe(false)
  expect(ipDiCasa('192.168.0.2/x')).toBe(false)
})
