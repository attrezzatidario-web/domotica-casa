import { expect, test } from 'vitest'
import { contenuto, cottura } from './bimby.ts'

test('legge la cottura anche se arriva come testo dentro la notifica', () => {
  const d = contenuto({ cookingActivity: JSON.stringify({ deviceId: 'x', state: 'RUNNING', remainingDuration: '600', primaryInfo: '98,5', secondaryInfo: '---', leadingText: 'Risotto' }) })
  expect(cottura(d, 1000)).toMatchObject({ stato: 'cottura', finisce: 601000, temperatura: 98.5, obiettivo: null, ricetta: 'Risotto' })
})

test('in pausa conserva i secondi; uno stato sconosciuto vale fermo', () => {
  expect(cottura({ state: 'PAUSED', remainingDuration: 90 }, 0)).toMatchObject({ stato: 'pausa', restano: 90, finisce: null })
  expect(cottura({ state: 'ACKNOWLEDGED' }, 0).stato).toBe('fermo')
  expect(contenuto({ altro: 1 })).toBe(null)
})
