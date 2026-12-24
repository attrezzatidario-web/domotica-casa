// Casa di esempio: si modifica dall'app, nella sezione Gestisci.
const d = (id, nome, tipo, stanza, app, stato, pref = false) => ({ id, nome, tipo, stanza, app, pref, stato })

export const casaEsempio = () => ({
  versione: 1,
  stanze: [
    { id: 'soggiorno', nome: 'Soggiorno' },
    { id: 'cucina', nome: 'Cucina' },
    { id: 'camera', nome: 'Camera' },
    { id: 'bagno', nome: 'Bagno' },
  ],
  dispositivi: [
    d('l1', 'Lampadario', 'luce', 'soggiorno', 'iotty', { on: true, lum: 80 }, true),
    d('l2', 'Lampada divano', 'luce', 'soggiorno', 'SmartLife', { on: false, lum: 40 }),
    d('t1', 'Tapparella', 'tapparella', 'soggiorno', 'iotty', { pos: 60 }, true),
    d('c1', 'Clima', 'clima', 'soggiorno', 'Daikin', { on: true, target: 21, temp: 19.5, modo: 'Caldo' }, true),
    d('p1', 'Presa TV', 'presa', 'soggiorno', 'eWeLink', { on: true }),
    d('l3', 'Piano lavoro', 'luce', 'cucina', 'iotty', { on: false, lum: 100 }, true),
    d('e1', 'Lavastoviglie', 'elettrodomestico', 'cucina', 'hOn', { on: true, fase: 'In funzione' }),
    d('l4', 'Luce camera', 'luce', 'camera', 'iotty', { on: false, lum: 60 }),
    d('t2', 'Tapparella', 'tapparella', 'camera', 'iotty', { pos: 0 }),
    d('c2', 'Clima', 'clima', 'camera', 'Daikin', { on: false, target: 20, temp: 18.5, modo: 'Caldo' }),
    d('l5', 'Specchio', 'luce', 'bagno', 'SmartLife', { on: false, lum: 100 }),
    d('e2', 'Lavatrice', 'elettrodomestico', 'bagno', 'hOn', { on: false, fase: 'Spenta' }),
  ],
})
