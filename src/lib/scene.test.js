import { describe, expect, it, vi } from 'vitest'
vi.mock('./server.js', () => ({ motore: vi.fn(), server: {} }))
const { azioneNuova, faseAllarme, fraseAzioni, fraseQuando, idee, manca, nomeAuto, quandoScatta } = await import('./scene.js')

const casa = { dispositivi: [{ id: 'sn1', nome: 'Porta', tipo: 'sensore' }, { id: 'c', tipo: 'clima', stato: { target: 22, modo: 'Freddo' } }] }

describe('scene', () => {
  it('descrive quando parte', () => {
    expect(quandoScatta({ tipo: 'sensore', id: 'sn1' }, casa)).toBe('Si apre: Porta')
    expect(quandoScatta({ tipo: 'orario', ora: '07:30', giorni: [1, 2] }, casa)).toBe('Alle 07:30, lun, mar')
  })
  it('azione del clima completa', () => expect(azioneNuova('c', casa).patch).toEqual({ on: true, target: 22, modo: 'Freddo' }))
  it('dice cosa manca', () => expect(manca({ nome: 'x', quando: { tipo: 'tasto' }, azioni: [] })).toMatch('azione'))
  it('conto alla rovescia', () => expect(faseAllarme({ fase: 'ingresso', scade: 10000 }, 1000).testo).toBe('Disinserisci: 9 s'))
  it('la dice a parole', () => {
    expect(fraseQuando({ tipo: 'sensore', id: 'sn1' }, casa)).toBe('Quando apro Porta')
    expect(fraseAzioni([{ tipo: 'dispositivo', id: 'c', patch: { on: true, target: 22 } }, { tipo: 'notifica', testo: '' }], casa)).toBe('accendi ? a 22°, avvisami sul telefono')
    expect(nomeAuto({ azioni: [{ tipo: 'notifica' }] }, casa)).toBe('Avvisami sul telefono')
  })
  it('propone solo esempi possibili', () => {
    const piena = { dispositivi: [{ id: 's', nome: "Porta d'ingresso", tipo: 'sensore', ewelink: {} }, { id: 'l', nome: 'Entrata', tipo: 'luce', tuya: {} }] }
    expect(idee(piena).map((i) => i.nome)).toEqual(['Rientro a casa', 'Buonanotte', 'Avvisami se aprono'])
    expect(idee({ dispositivi: [] })).toEqual([])
  })
})
