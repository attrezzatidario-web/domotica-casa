// Diario della casa e apparecchi che non rispondono. Funzioni pure, usate dal server e dall'app.
import { daModulo } from '../scene/corsa.js'

const MIN = 60000
export const ZITTO = 30 * MIN // quanto deve tacere un apparecchio prima di dirlo
export const SCARICA = 15 // batteria da cambiare, in percento

// lo stato di un dispositivo in una parola: serve sia al server sia a chi comanda dall'app
export function parola(x, s) {
  if (['luce', 'presa', 'tv'].includes(x.tipo)) return typeof s.on !== 'boolean' ? null : s.on ? 'Accesa' : 'Spenta'
  if (x.tipo === 'clima') return typeof s.on !== 'boolean' ? null : s.on ? 'Acceso' : 'Spento'
  if (x.tipo === 'sensore') return typeof s.aperto !== 'boolean' ? null : s.aperto ? 'Aperta' : 'Chiusa'
  if (x.tipo === 'tapparella') return typeof s.pos !== 'number' ? null : s.pos <= 2 ? 'Chiusa' : s.pos >= 98 ? 'Aperta' : `Al ${Math.round(s.pos / 5) * 5}%`
  if (x.tipo === 'lavatrice') return { running: 'Avviata', paused: 'In pausa', ready: 'Ferma' }[s.macchina] ?? null
  if (x.tipo === 'sirena') return s.suona ? 'Suona' : s.corrente === false ? 'Senza corrente' : 'Pronta'
  return null
}

const della = (x) => (x.tuya ? 'tuya' : x.ewelink ? 'ewelink' : null)
// quello che si e' letto adesso, per dispositivo di casa. Chi non si e' letto manca: non si inventa nulla
export function letture(dispositivi, { ewelink, tuya }) {
  const fonti = { ewelink, tuya }, fuori = {}
  for (const x of dispositivi) {
    const s = della(x), v = s && fonti[s]?.find((d) => (x.tipo === 'centralina' ? d.canali?.[0]?.centralina : d.id === x[s].id))
    if (!v) continue
    const k = v.canali?.find((c) => c.canale === x[s].canale) ?? {}
    fuori[x.id] = { online: v.online !== false, batteria: v.batteria ?? null, stato: v.online === false ? null : parola(x, k.pos === undefined ? k : { pos: daModulo(k.pos, x.corsa) }) }
  }
  return fuori
}

// eventi fra la fotografia di prima e quella di adesso. scattati = quando eWeLink ha avvisato di un'apertura
export function differenze(prima, stati, dispositivi, { scattati = {}, visti = {}, adesso }) {
  const lista = [], di = (x, testo, t = adesso) => lista.push({ t, tipo: x.tipo, nome: x.nome, testo, dispositivo: x.id })
  for (const x of dispositivi) {
    const ora = stati[x.id], era = prima[x.id]
    const scatto = scattati[x.id] > (visti[x.id] ?? Infinity) ? scattati[x.id] : null // un'apertura nuova, con l'ora esatta
    if (x.tipo === 'movimento') { if (scatto && scatto - (visti[x.id] ?? 0) > 10 * MIN) di(x, 'Movimento', scatto); continue }
    if (x.tipo === 'sensore' && scatto) {
      if (era !== 'Aperta') di(x, 'Aperta', scatto)
      if (ora === 'Chiusa') di(x, 'Chiusa', Math.max(scatto + 1000, adesso - 1000))
      continue
    }
    if (!ora || !era || ora === era) continue
    if (x.tipo === 'lavatrice') { if (ora === 'Ferma') di(x, 'Bucato pronto'); else di(x, era === 'In pausa' && ora === 'Avviata' ? 'Ripresa' : ora); continue }
    if (x.tipo === 'sirena' && ora === 'Pronta') { di(x, era === 'Suona' ? 'Ha smesso' : 'Di nuovo alimentata'); continue }
    di(x, ora)
  }
  return lista
}

// le righe che scrive il motore di scene e allarme, messe nella forma del diario
export function dalMotore(righe, dopo) {
  return righe.filter((r) => r.t > dopo).map(({ t, testo }) => {
    const [, capo, resto] = testo.match(/^(Vacanza|Scena|Panico): (.+)$/) ?? []
    if (capo === 'Vacanza') return { t, tipo: 'vacanza', nome: 'Modalità vacanza', testo: resto[0].toUpperCase() + resto.slice(1) }
    if (capo === 'Scena') return { t, tipo: 'scena', nome: resto, testo: 'Scena avviata' }
    if (/^Allarme (dis)?inserito$/.test(testo)) return { t, tipo: 'allarme', nome: 'Allarme', testo: testo === 'Allarme inserito' ? 'Inserito' : 'Disinserito' }
    if (/allarme|panico|sirena|conto alla rovescia/i.test(testo)) return { t, tipo: 'allarme', nome: 'Allarme', testo }
    if (/internet|collegata/i.test(testo)) return { t, tipo: 'rete', nome: 'Casa', testo }
    return { t, tipo: 'scena', nome: 'Scena', testo }
  })
}

// lo stesso fatto arriva da piu' parti (l'app, il motore, la lettura): se ne scrive uno solo
export function nuovi(eventi, recenti) {
  const visti = [...recenti]
  return eventi.filter((e) => {
    const doppio = visti.some((v) => Math.abs(e.t - v.t) < 15 * MIN && (
      (v.nome === e.nome && v.testo.split(' · ')[0] === e.testo && !visti.some((w) => w.nome === e.nome && w.testo !== v.testo && w.t > v.t && w.t <= e.t))
      || (v.tipo === 'vacanza' && e.dispositivo && v.testo === `${e.testo === 'Spenta' ? 'Spengo' : 'Accendo'} ${e.nome}`)))
    if (!doppio) visti.push(e)
    return !doppio
  })
}

// chi tace da mezz'ora, chi torna, chi ha la batteria scarica. prima/stato: { id: { dal, detto, avvisato, batteria, batteriaDetta } }
export function guardia(prima, stati, dispositivi, { adesso, zitti = [], subito = [], giorno }) {
  const stato = {}, muti = [], scarichi = [], eventi = []
  for (const x of dispositivi) {
    const l = stati[x.id], v = { ...prima[x.id] }, puo = !zitti.includes(x.id) && (giorno || subito.includes(x.id))
    if (l?.online === false) {
      v.dal ??= adesso
      if (adesso - v.dal >= ZITTO) {
        if (!v.detto) { v.detto = true; eventi.push({ t: adesso, tipo: 'guasto', nome: x.nome, testo: 'Non risponde', dispositivo: x.id }) }
        if (!v.avvisato && puo) { v.avvisato = true; muti.push(x.nome) }
      }
    } else if (l) {
      if (v.detto) eventi.push({ t: adesso, tipo: 'ritorno', nome: x.nome, testo: 'Di nuovo in linea', dispositivo: x.id })
      delete v.dal; delete v.detto; delete v.avvisato
    }
    if (l?.batteria != null && l.online) {
      if (l.batteria <= SCARICA) {
        v.batteria = l.batteria
        if (!v.batteriaDetta && puo) { v.batteriaDetta = true; scarichi.push(`${x.nome} (${l.batteria}%)`); eventi.push({ t: adesso, tipo: 'guasto', nome: x.nome, testo: `Batteria al ${l.batteria}%`, dispositivo: x.id }) }
      } else if (v.batteria != null && l.batteria > SCARICA + 10) { delete v.batteria; delete v.batteriaDetta }
    }
    if (Object.keys(v).length) stato[x.id] = v
  }
  const avvisi = []
  if (muti.length) avvisi.push([muti.length === 1 ? `${muti[0]} non risponde` : `${muti.length} apparecchi non rispondono`, muti.length === 1 ? 'Da mezz\'ora: controlla corrente, batteria o Wi-Fi.' : muti.join(', ')])
  if (scarichi.length) avvisi.push(['Batteria da cambiare', scarichi.join(', ')])
  return { stato, avvisi, eventi }
}

// cosa mostrare nell'app fra le cose da controllare
export const daControllare = (stato, dispositivi, adesso) => dispositivi.flatMap((x) => {
  const v = stato?.[x.id], r = []
  if (v?.dal && adesso - v.dal >= ZITTO) r.push({ x, tipo: 'muto', dal: v.dal })
  if (v?.batteria != null) r.push({ x, tipo: 'batteria', quanto: v.batteria })
  return r
})
