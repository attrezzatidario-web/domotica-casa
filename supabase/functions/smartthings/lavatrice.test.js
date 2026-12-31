import { expect, test } from 'vitest'
import { avvisi, comandoLavatrice, daLeggere, lavora, leggiLavatrice, minuti, nomeProgramma } from './lavatrice.js'

const v = (value) => ({ value })
const vera = {
  washerOperatingState: { machineState: v('run'), completionTime: v('2026-12-31T12:22:00Z') }, remoteControlStatus: { remoteControlEnabled: v('true') },
  'samsungce.washerOperatingState': { operatingState: v('running'), washerJobState: v('rinse'), progress: v(4) },
  'samsungce.washerCycle': { washerCycle: v('Table_02_Course_27') }, 'samsungce.autoDispenseDetergent': { remainingAmount: v('less') },
  'samsungce.flexibleAutoDispenseDetergent': { type: v('regularSoftener'), remainingAmount: v('unknown') }, powerConsumptionReport: { powerConsumption: v({ energy: 0 }) },
}
const fine = Date.parse('2026-12-31T12:22:00Z')
test('dalla macchina vera alle voci dell\'app', () => {
  const s = leggiLavatrice(vera, true)
  expect(s).toMatchObject({ macchina: 'running', fase: 'rinse', programma: '27', detersivo: 'less', seconda: null, secondaTipo: 'Ammorbidente', remoto: true, wh: null, finisce: fine })
  expect([nomeProgramma('27'), nomeProgramma('A0'), nomeProgramma(null)]).toEqual(['Risciacquo e centrifuga', 'Programma A0', null])
  expect(minuti(s, fine - 90000)).toBe(2)
  expect([lavora(s, fine), lavora(s, fine + 31 * 60000), lavora({ ...s, fuori: true }, fine)]).toEqual([true, false, false])
  expect(leggiLavatrice({}, false)).toMatchObject({ fuori: true, macchina: null, programma: null, detersivo: null })
})
test('avvisa a fine ciclo e quando finisce il detersivo, una volta sola', () => {
  const s = leggiLavatrice(vera, true), ferma = { ...s, macchina: 'ready', finisce: null }
  expect(avvisi(s, ferma, fine)).toEqual([['Lavasciuga', 'Il bucato è pronto']])
  expect(avvisi(s, ferma, fine - 40 * 60000)).toEqual([]) // interrotta
  expect(avvisi(ferma, ferma, fine)).toEqual([])
  expect(avvisi({ ...ferma, detersivo: 'normal' }, ferma, fine)).toHaveLength(1)
  expect(avvisi(ferma, { ...ferma, detersivo: 'empty' }, fine)).toEqual([['Detersivo', 'La vaschetta è vuota']])
  expect(avvisi(null, ferma, fine)).toEqual([])
})
test('comandi e ritmo di lettura', () => {
  expect(comandoLavatrice('start')).toMatchObject({ command: 'start' })
  expect(comandoLavatrice('setDelayEnd')).toBeNull()
  const s = leggiLavatrice(vera, true)
  expect([daLeggere(s, 1, 60001 - 9000), daLeggere({ ...s, macchina: 'ready' }, 1, 100000), daLeggere(null, null, 0)]).toEqual([true, false, true])
})
