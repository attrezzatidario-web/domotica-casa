import { describe, expect, it } from 'vitest'
import { confermato, inserisci, oraDiRoma, richiesta, scaduto, scatta, sceneDellOra, sceneDelSensore, SPENTO } from './motore.ts'

const a = { sensori: ['sn1'], sirene: ['s'], uscita: 30, ingresso: 20 }
const t = Date.parse('2026-12-26T21:00:00Z') // le 22:00 di sabato a Roma

describe('allarme', () => {
  it('da spento non succede niente', () => expect(scatta(a, SPENTO, 'sn1', t).fai).toBe('niente'))
  it('durante l\'uscita non scatta', () => expect(scatta(a, inserisci(a, t), 'sn1', t + 10000).fai).toBe('niente'))
  it('dopo l\'uscita aspetta il ritardo di ingresso, poi suona', () => {
    const r = scatta(a, inserisci(a, t), 'sn1', t + 40000)
    expect(r.fai).toBe('attendi')
    expect(scaduto(r.stato, t + 50000)).toBeNull()
    expect(scaduto(r.stato, t + 60000).fase).toBe('scattato')
  })
  it('senza ritardo suona subito, e ripete solo dopo un minuto', () => {
    const r = scatta({ ...a, ingresso: 0 }, inserisci(a, t), 'sn1', t + 40000)
    expect(r.fai).toBe('suona')
    expect(scatta(a, r.stato, 'sn1', t + 50000).fai).toBe('niente')
    expect(scatta(a, r.stato, 'sn1', t + 200000).fai).toBe('suona')
  })
  it('ignora i sensori non scelti', () => expect(scatta(a, inserisci(a, t), 'sn9', t + 40000).fai).toBe('niente'))
})

describe('scene', () => {
  const r = { allarme: a, scene: [
    { id: '1', attiva: true, quando: { tipo: 'orario', ora: '22:00', giorni: [6] }, azioni: [] },
    { id: '2', attiva: true, solo: 'spento', quando: { tipo: 'sensore', id: 'm' }, azioni: [] },
    { id: '3', attiva: false, quando: { tipo: 'sensore', id: 'm' }, azioni: [] },
  ] }
  it('ora di Roma', () => expect(oraDiRoma(t)).toEqual({ ora: '22:00', data: '2026-12-26', giorno: 6 }))
  it('a orario una volta sola nel minuto', () => {
    const [x] = sceneDellOra(r, t, {}, SPENTO)
    expect(x.scena.id).toBe('1')
    expect(sceneDellOra(r, t + 20000, { 1: x.segno }, SPENTO)).toEqual([])
  })
  it('rispetta attiva e condizione sull\'allarme', () => {
    expect(sceneDelSensore(r, 'm', SPENTO).map((s) => s.id)).toEqual(['2'])
    expect(sceneDelSensore(r, 'm', inserisci(a, t))).toEqual([])
  })
})

describe('comandi', () => {
  it('clima con stato completo', () => expect(richiesta({ hon: { id: 'c' }, stato: { on: false, target: 21, modo: 'Caldo' } }, { on: true }).corpo).toEqual({ azione: 'comando', id: 'c', on: true, target: 21, modo: 'Caldo' }))
  it('tapparella', () => expect(richiesta({ ewelink: { id: 'e', canale: 'setclose' }, stato: {} }, { pos: 0 }).corpo).toMatchObject({ pos: 0, canale: 'setclose' }))
  it('non collegato', () => expect(richiesta({ stato: {} }, { on: true })).toBeNull())
  it('conferma solo se e\' scattato davvero', () => {
    expect(confermato({ canali: [{ aperto: false }] }, t)).toBe(false)
    expect(confermato({ canali: [{ aperto: false }], scattato: t - 5000 }, t)).toBe(true)
    expect(confermato({ canali: [{ movimento: true }] }, t)).toBe(true)
    expect(confermato(undefined, t)).toBe(false)
  })
})
