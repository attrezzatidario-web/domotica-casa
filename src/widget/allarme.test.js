import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

const sorgente = readFileSync(new URL('./allarme.js.txt', import.meta.url), 'utf8')

// finti oggetti di Scriptable: raccolgono i testi scritti e le richieste fatte
async function prova({ famiglia, inApp = false, scelta = 0, risposta, voluto }) {
  const testi = [], richieste = []
  const elemento = () => new Proxy({ addStack: elemento, addText: (t) => { testi.push(t); return {} }, addImage: () => ({}), addSpacer() {}, setPadding() {}, topAlignContent() {}, centerAlignContent() {}, layoutVertically() {} }, {})
  class Request { async loadJSON() { richieste.push(JSON.parse(this.body).azione); return risposta } }
  class Alert { addAction() {} addCancelAction() {} set title(t) { testi.push(t) } set message(t) { testi.push(t) } async presentSheet() { return scelta } }
  class Color { static dynamic() { return {} } }
  class DateFormatter { string() { return '10:00' } }
  const Font = new Proxy({}, { get: () => () => ({}) })
  const AsyncFunction = (async () => {}).constructor
  await new AsyncFunction('Color', 'Request', 'Alert', 'DateFormatter', 'Font', 'ListWidget', 'SFSymbol', 'Size', 'URLScheme', 'Script', 'config', 'args', sorgente)(
    Color, Request, Alert, DateFormatter, Font, function () { return elemento() }, { named: () => ({}) }, class {}, { forRunningScript: () => 'scriptable:///run/Allarme' }, { setWidget() {}, complete() {} }, { runsInApp: inApp, widgetFamily: famiglia }, { queryParameters: voluto ? { azione: voluto } : {} })
  return { testi: testi.join(' | '), richieste }
}
const stato = (fase, aperto = false) => ({ allarme: { fase }, uscita: 30, sensori: [{ nome: 'Porta', aperto, controllato: true }] })

test('ogni misura del widget si disegna', async () => {
  for (const famiglia of ['small', 'medium', 'accessoryRectangular', 'accessoryCircular']) await prova({ famiglia, risposta: stato('spento') })
  expect((await prova({ famiglia: 'medium', risposta: stato('spento', true) })).testi).toContain('Porta: aperta')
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
