import { expect, test } from 'vitest'
import { aggiorna, chiedeAllarme, comandiTv, correggi, esito, frase, millanta, parla, racconto, soloNome } from './alexa.js'
import modello from '../../../alexa/modello.it-IT.json'

const luce = { id: 'l', nome: 'Lampadario', tipo: 'luce', stanza: 's', stato: { on: false, lum: 10 }, tuya: { id: 'T', canale: 'a' } }
const tap = { id: 'p', nome: 'Tapparelle', tipo: 'tapparella', stanza: 's', stato: { pos: 100 }, ewelink: { id: 'E', canale: 'setclose' } }

test('la prima parola torna al suo posto', () => {
  expect(frase({ name: 'Dico_accendi', slots: { frase: { value: 'la luce' } } })).toBe('accendi la luce')
  expect(frase({ name: 'Dico', slots: { frase: { value: 'che ore sono' } } })).toBe('che ore sono')
  expect(frase({ name: 'Dico', slots: { frase: {} } })).toBe('')
})
test('si comanda solo con valori sensati', () => {
  expect(correggi(luce, { on: true, lum: 500 })).toEqual({ on: true, lum: 100 })
  expect(correggi(luce, { lum: 30 })).toEqual({ on: true, lum: 30 })
  expect(correggi(tap, { on: false })).toEqual({ pos: 0 })
  expect(correggi({ ...luce, tipo: 'sirena' }, { on: true })).toBeNull()
  expect(correggi(undefined, { on: true })).toBeNull()
  expect(comandiTv({ accesa: true, volume: 90, app: 'Netflix', tasto: 'X' })).toEqual([{ accesa: true }, { volume: 60 }, { tasto: 'FUNCTIONS_NETFLIX' }])
})
test('il racconto usa gli stati letti e non mostra i codici dei produttori', () => {
  const d = aggiorna([luce, tap], [{ id: 'T', online: true, canali: [{ canale: 'a', on: true, lum: 40 }] }], (v) => v)
  const t = racconto({ dispositivi: d, stanze: [{ id: 's', nome: 'Soggiorno' }], allarme: 'spento', tv: null, meteo: null, adesso: 0 })
  expect(t).toContain('Lampadario (luce, Soggiorno) [id l]: accesa al 40%')
  expect(t).not.toMatch(/setclose|"T"/)
})
test('non dice di aver fatto cio\' che non ha fatto, e nomina le parti saltate', () => {
  expect(millanta({ risposta: "Ho spento la luce dell'entrata." })).toBe(true)
  expect(millanta({ risposta: "Ho spento la luce.", apparecchi: [{ id: 'l', on: false }] })).toBe(false)
  expect(millanta({ risposta: 'La luce è accesa.' })).toBe(false)
  expect(esito({ risposta: 'Volume a 45.', tv: { volume: 45 }, non_fatto: 'non ho trovato la cantina.' })).toBe('Volume a 45. Non ho trovato la cantina.')
  expect(['inserisci l\'allarme', 'attiva allarme', 'disinserisci l\'allarme', 'disattiva l\'antifurto', 'non inserire l\'allarme', 'spegni le luci'].map((d) => chiedeAllarme(d))).toEqual([true, true, false, false, false, false])
  expect([chiedeAllarme('sì', [{ role: 'user', content: 'metti l\'allarme' }]), chiedeAllarme('sì', [{ role: 'user', content: 'togli l\'allarme' }])]).toEqual([true, false])
  expect(esito({ risposta: 'Fatto.', tv: { volume: 45 } }, ['la TV'])).toBe('Non sono riuscito con la TV.')
  expect([soloNome('apri casa nostra'), soloNome('casa nostra'), soloNome('apri la tapparella')]).toEqual([true, true, false])
})
test('racconta i soprannomi e la lavasciuga', () => {
  const t = racconto({ dispositivi: [{ ...luce, detto: 'lampada 1' }, { id: 'w', nome: 'Lavasciuga', tipo: 'lavatrice', stanza: 's', stato: { macchina: 'running', fase: 'rinse', finisce: 600000, detersivo: 'less' } }], stanze: [], allarme: 'spento', tv: null, meteo: null, adesso: 0 })
  expect(t).toContain('detto anche: lampada 1')
  expect(t).toContain('sta lavorando, fase risciacquo, mancano 10 minuti, detersivo: sta finendo')
})
test('la risposta aperta resta in ascolto, quella chiusa no', () => {
  expect(parla('Ciao **a** te', { aperta: true }).response).toMatchObject({ shouldEndSession: false, outputSpeech: { text: 'Ciao a te' }, directives: [{ type: 'Dialog.ElicitSlot' }] })
  expect(parla('Ok').response.directives).toBeUndefined()
})
test('il modello vocale non ha frasi doppie e gli intenti hanno lo slot', () => {
  const m = modello.interactionModel.languageModel, frasi = m.intents.flatMap((i) => i.samples)
  expect(new Set(frasi).size).toBe(frasi.length)
  for (const i of m.intents.filter((x) => x.name.startsWith('Dico'))) { expect(i.slots[0].name).toBe('frase'); expect(i.name).toMatch(/^[A-Za-z_]+$/); expect(i.samples.every((s) => /^[a-zàèéìòù' ]+ \{frase\}$/.test(s))).toBe(true) }
})
