import { expect, test } from 'vitest'
import { impronta, riassunto } from './widget.ts'

const casa = [{ id: 'a', nome: 'Porta', tipo: 'sensore', ewelink: { id: '1', canale: '0' } }, { id: 'b', nome: 'Finestra', tipo: 'sensore', ewelink: { id: '2', canale: '0' } }, { id: 'm', nome: 'Passo', tipo: 'movimento', ewelink: { id: '3', canale: '0' } }]
const letto = (id, aperto, online = true) => ({ id, online, canali: [{ canale: '0', aperto }] })

test('solo porte e finestre, con lo stato letto', () => {
  expect(riassunto(casa, ['a'], [letto('1', true), letto('2', false)])).toEqual([{ nome: 'Porta', aperto: true, controllato: true }, { nome: 'Finestra', aperto: false, controllato: false }])
})
test('se non si sa, non dice chiuso', () => {
  expect(riassunto(casa, [], [letto('1', false, false)]).map((s) => s.aperto)).toEqual([null, null])
  expect(riassunto(casa, [], null).map((s) => s.aperto)).toEqual([null, null])
})
test('della chiave si salva solo l\'impronta', async () => {
  expect(await impronta('abc')).toMatch(/^ba7816bf[0-9a-f]{56}$/)
})
