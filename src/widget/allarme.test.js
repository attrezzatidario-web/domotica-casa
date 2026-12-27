import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

const sorgente = readFileSync(new URL('./allarme.js.txt', import.meta.url), 'utf8')

// finti oggetti di Scriptable: raccolgono i testi scritti e le richieste fatte
async function prova({ famiglia, inApp = false, scelta = 0, risposta, voluto, tocco, memoria = {} }) {
  const testi = [], richieste = [], tasti = []
  const Keychain = { contains: (k) => k in memoria, get: (k) => memoria[k], set: (k, v) => { memoria[k] = v } }
  const elemento = () => new Proxy({ addStack: elemento, addText: (t) => { testi.push(t); return {} }, addImage: () => ({}), addDate: (q) => { testi.push(`timer ${q.getTime()}`); return { applyTimerStyle() {}, rightAlignText() {} } }, addButton: (t, o) => tasti.push(`${t}:${o.id}`), addSpacer() {}, setPadding() {}, topAlignContent() {}, centerAlignContent() {}, layoutVertically() {} }, {})
  class Request { async loadJSON() { richieste.push(JSON.parse(this.body).azione); return risposta } }
  class Alert { addAction() {} addCancelAction() {} set title(t) { testi.push(t) } set message(t) { testi.push(t) } async presentSheet() { return scelta } }
  class Color { static dynamic() { return {} } }
  class DateFormatter { string() { return '10:00' } }
  const Font = new Proxy({}, { get: () => () => ({}) })
  class LinearGradient {}
  const AsyncFunction = (async () => {}).constructor
  await new AsyncFunction('Color', 'Request', 'Alert', 'DateFormatter', 'Font', 'ListWidget', 'SFSymbol', 'Size', 'URLScheme', 'Script', 'config', 'args', 'Keychain', 'LinearGradient', sorgente)(
    Color, Request, Alert, DateFormatter, Font, function () { return elemento() }, { named: () => ({}) }, class {}, { forRunningScript: () => 'scriptable:///run/Allarme' }, { setWidget() {}, complete() {} }, { runsInApp: inApp, widgetFamily: famiglia }, { queryParameters: voluto ? { azione: voluto } : {}, widgetAction: tocco ? { id: tocco } : null }, Keychain, LinearGradient)
  return { testi: testi.join(' | '), richieste, tasti }
}
const stato = (fase, aperto = false) => ({ allarme: { fase }, uscita: 30, sensori: [{ nome: 'Porta', aperto, controllato: true }] })

test('ogni misura del widget si disegna', async () => {
  for (const famiglia of ['small', 'medium', 'accessoryRectangular', 'accessoryCircular']) await prova({ famiglia, risposta: stato('spento') })
  expect((await prova({ famiglia: 'medium', risposta: stato('spento', true) })).testi).toContain('Porta | Aperta')
  expect((await prova({ famiglia: 'small', risposta: stato('spento', true) })).testi).toContain('Porta: aperta')
  expect((await prova({ famiglia: 'small', risposta: stato('scattato') })).testi).toContain('Scattato')
  expect((await prova({ famiglia: 'small', risposta: { errore: 'Chiave non valida' } })).testi).toContain('Stato non letto')
})
test('disegnare il widget non inserisce mai l\'allarme', async () => {
  expect((await prova({ famiglia: 'medium', risposta: stato('spento') })).richieste).toEqual(['widget'])
})
test('toccando il widget senza scegliere non succede niente', async () => {
  for (const fase of ['spento', 'inserito']) expect((await prova({ inApp: true, scelta: -1, risposta: stato(fase) })).richieste).toEqual(['widget'])
})
test('il tasto inserisce subito, ma solo se era spento', async () => {
  expect((await prova({ inApp: true, voluto: 'inserisci', risposta: stato('spento') })).richieste).toEqual(['widget', 'widget-inserisci'])
  expect((await prova({ inApp: true, voluto: 'inserisci', risposta: stato('inserito') })).richieste).toEqual(['widget'])
})
test('per disinserire serve la conferma', async () => {
  expect((await prova({ inApp: true, voluto: 'disinserisci', scelta: -1, risposta: stato('inserito') })).richieste).toEqual(['widget'])
  expect((await prova({ inApp: true, voluto: 'disinserisci', scelta: 0, risposta: stato('scattato') })).richieste).toEqual(['widget', 'widget-disinserisci'])
  expect((await prova({ inApp: true, voluto: 'disinserisci', risposta: stato('spento') })).richieste).toEqual(['widget'])
})
test('il pulsante del widget inserisce con un tocco', async () => {
  expect((await prova({ famiglia: 'medium', risposta: stato('spento') })).tasti).toEqual(['Inserisci:inserisci'])
  expect((await prova({ tocco: 'inserisci', risposta: stato('inserito') })).richieste).toEqual(['widget-inserisci'])
})
test('dal widget si disinserisce solo con due tocchi ravvicinati', async () => {
  const memoria = {}
  expect((await prova({ famiglia: 'small', memoria, risposta: stato('inserito') })).tasti).toEqual(['Disinserisci:disinserisci'])
  expect((await prova({ tocco: 'disinserisci', memoria, risposta: stato('inserito') })).richieste).toEqual([])
  expect((await prova({ famiglia: 'small', memoria, risposta: stato('inserito') })).tasti).toEqual(['Conferma spegni:conferma'])
  expect((await prova({ tocco: 'conferma', memoria, risposta: stato('spento') })).richieste).toEqual(['widget-disinserisci'])
})
test('una conferma vecchia o non chiesta non spegne niente', async () => {
  expect((await prova({ tocco: 'conferma', risposta: stato('inserito') })).richieste).toEqual([])
  const memoria = { 'allarme-casa': JSON.stringify({ chiesto: Date.now() - 60000 }) }
  expect((await prova({ tocco: 'conferma', memoria, risposta: stato('inserito') })).richieste).toEqual([])
})
test('il timer parte solo quando l\'allarme e\' davvero attivo', async () => {
  const con = (dal) => ({ ...stato('inserito'), allarme: { fase: 'inserito', dal } })
  expect((await prova({ famiglia: 'medium', risposta: con(1000) })).testi).toContain('timer 1000')
  const inUscita = (await prova({ famiglia: 'medium', risposta: con(Date.now() + 30000) })).testi
  expect(inUscita).toContain('Attivo alle')
  expect(inUscita).not.toContain('timer')
})
