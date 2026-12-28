import { expect, test, it } from 'vitest'
import { accogli, fuori, postiLiberi, comandabile, applica, comandiScenario, descrivi, inverti, riepilogo, SCENARI, statoStanza, testoWifi, lineaDi, bimbyFase, stanzaDalNome } from './casa.js'

const d = (id, tipo, stato, stanza = 'soggiorno') => ({ id, nome: id, tipo, stanza, stato })
const casaEsempio = () => ({
  stanze: [{ id: 'soggiorno', nome: 'Soggiorno' }],
  dispositivi: [
    d('l1', 'luce', { on: true, lum: 80 }), d('l2', 'luce', { on: true, lum: 40 }),
    d('cl', 'clima', { on: true, target: 21, temp: 19.5, modo: 'Caldo' }), d('tp', 'tapparella', { pos: 50 }),
    d('p1', 'presa', { on: true }), d('e1', 'elettrodomestico', { on: true, fase: 'In funzione' }),
  ],
})

const scena = (id) => SCENARI.find((s) => s.id === id)
const trova = (c, id) => c.dispositivi.find((x) => x.id === id)

test('Esco spegne luci e clima, chiude le tapparelle, non tocca prese ed elettrodomestici', () => {
  const prima = casaEsempio()
  const dopo = applica(prima, comandiScenario(prima, scena('esco')))
  for (const x of dopo.dispositivi) {
    if (x.tipo === 'luce' || x.tipo === 'clima') expect(x.stato.on).toBe(false)
    if (x.tipo === 'tapparella') expect(x.stato.pos).toBe(0)
  }
  for (const id of ['p1', 'e1']) expect(trova(dopo, id)).toEqual(trova(prima, id))
  expect(comandiScenario(dopo, scena('esco'))).toEqual([])
})

test('annullare uno scenario riporta tutto a prima', () => {
  const prima = casaEsempio()
  const comandi = comandiScenario(prima, scena('notte'))
  const indietro = comandi.map(({ id }) => ({ id, patch: trova(prima, id).stato }))
  expect(applica(applica(prima, comandi), indietro)).toEqual(prima)
})

test('testi e comando rapido', () => {
  const c = casaEsempio()
  expect(descrivi(trova(c, 'cl'))).toBe('Caldo 21°')
  expect(descrivi(trova(c, 'tp'))).toBe('Aperta al 50%')
  expect(inverti(trova(c, 'tp'))).toEqual({ pos: 0 })
  expect(riepilogo(c)).toBe('2 luci accese, 1 clima acceso')
})

test('una stanza vuota non rompe nulla', () => {
  expect(statoStanza(casaEsempio(), 'nessuna')).toMatchObject({ accese: 0, chiarore: 0, apertura: null, temp: null })
})

test('un sensore che non risponde non passa mai per chiuso', () => {
  const con = (...v) => ({ stanze: [], dispositivi: v.map((aperto, i) => d('s' + i, 'sensore', { aperto })) })
  expect(descrivi(con(null).dispositivi[0])).toBe('Da collegare')
  expect(descrivi({ ...con(null).dispositivi[0], ewelink: { id: 'x' } })).toBe('Non risponde')
  expect(riepilogo(con(false, null))).toBe('Luci spente')
  expect(riepilogo(con(false, false))).toBe('Luci spente, porte e finestre chiuse')
  expect(riepilogo(con(true, null))).toBe('Luci spente, 1 porta o finestra aperta')
  for (const s of SCENARI) expect(comandiScenario(con(true), s)).toEqual([])
})

test('la TV apre la sua app, non finge uno stato e gli scenari la lasciano stare', () => {
  const tv = { ...d('tv', 'tv', {}), app: 'SmartThings' }, casa = { ...casaEsempio(), dispositivi: [tv] }
  expect(fuori(tv, true)).toBe('smartthings://')
  expect(fuori(tv, false)).toMatch(/^https:/)
  expect(fuori({ ...tv, app: 'Alexa' }, true)).toBe(null)
  expect(comandabile(tv)).toBe(false)
  expect(descrivi(tv)).toBe('Da SmartThings')
  for (const s of SCENARI) expect(comandiScenario(casa, s)).toEqual([])
})

test('un interruttore a muro diventa la luce della sua stanza e prende il posto pronto nel 3D', () => {
  const casa = { stanze: [{ id: 'soggiorno', nome: 'Soggiorno' }, { id: 'camera', nome: 'Camera' }], dispositivi: [{ ...d('lm', 'luce', { on: false, lum: 45 }, 'camera'), app: 'Da collegare', punto: 'p', pref: true }] }
  expect(accogli('Luce Camera', casa)).toMatchObject({ id: 'lm', punto: 'p', tipo: 'luce', stanza: 'camera' })
  const salotto = accogli('Interruttore Salotto', casa)
  expect(salotto).toMatchObject({ tipo: 'luce', stanza: 'soggiorno' }); expect(salotto.id).toBe(undefined)
  expect(accogli('Presa frigo', casa)).toBe(null)
  expect(descrivi(d('x', 'luce', { on: true, lum: null }))).toBe('Accesa')
  expect(statoStanza({ dispositivi: [d('x', 'luce', { on: true, lum: null })] }, 'soggiorno').chiarore).toBe(1)
})

test('un sensore trovato propone il suo posto nel 3D, se e\' chiaro quale', () => {
  const s = (id, nome, piu) => ({ ...d(id, 'sensore', { aperto: null }), nome, punto: id, ...piu })
  const casa = { dispositivi: [s('sn1', "Porta d'ingresso"), s('sn2', 'Portafinestra soggiorno'), s('sn3', 'Finestra bagno', { ewelink: { id: 'x' } }), { ...d('tp', 'tapparella', { pos: 0 }), nome: 'Tapparelle', punto: 'tp' }] }
  expect(postiLiberi({ nome: 'Sensore ingresso', tipo: 'sensore' }, casa).scelto).toBe('sn1')
  expect(postiLiberi({ nome: 'SNZB-04PR2', tipo: 'sensore' }, casa)).toMatchObject({ scelto: '', liberi: [{ id: 'sn1' }, { id: 'sn2' }] })
  expect(postiLiberi({ nome: 'x', tipo: 'tapparella' }, casa).scelto).toBe('tp')
})

it('il QR del Wi-Fi protegge i caratteri speciali', () => {
  expect(testoWifi('Casa;1', 'a:b')).toBe('WIFI:T:WPA;S:Casa\\;1;P:a\\:b;;')
})

it('internet manca solo se tacciono tutti', () => {
  expect(lineaDi([{ online: false }, { online: false }, { online: false }])).toBe(false)
  expect(lineaDi([{ online: false }, { online: true }])).toBe(true)
  expect(lineaDi([{ online: false }])).toBe(null)
})

it('il Bimby non resta acceso se la notifica di fine si perde', () => {
  const s = { fase: 'cottura', quando: 0, finisce: 600000 }
  expect(bimbyFase(s, 1000)).toBe('cottura')
  expect(bimbyFase(s, 700000)).toBe('finito')
  expect(bimbyFase(s, 600000 + 16 * 60000)).toBe('fermo')
  expect(bimbyFase({ fase: null }, 0)).toBe('fermo')
})

test('dal nome si capisce la stanza, e quello di fuori va in Esterno', () => {
  const casa = { stanze: ['soggiorno', 'bagno', 'camera', 'esterna'].map((id) => ({ id, nome: id })) }
  expect(['Sensore Salotto', 'Sensore Bagno', 'Sensore esterno', 'Balcone', 'Boh'].map((n) => stanzaDalNome(n, casa))).toEqual(['soggiorno', 'bagno', 'esterna', 'esterna', undefined])
})
