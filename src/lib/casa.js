// Regole della casa: funzioni pure, senza interfaccia.
import { lavora, minuti, nomeFase } from '../../supabase/functions/smartthings/lavatrice.js'

export const APP = ['Da collegare', 'SmartLife', 'eWeLink', 'MOES', 'Trust WiFi', 'hOn', 'SmartThings', 'Alexa', 'Cookidoo']

export const TIPI = {
  luce: { nome: 'Luce', stato: { on: false, lum: 100 } },
  presa: { nome: 'Presa', stato: { on: false } },
  tapparella: { nome: 'Tapparella', stato: { pos: 100 } },
  clima: { nome: 'Clima', stato: { on: false, target: 21, temp: null, modo: 'Caldo' } },
  elettrodomestico: { nome: 'Elettrodomestico', stato: { on: false, fase: 'Spento' } },
  lavatrice: { nome: 'Lavatrice', stato: { macchina: null } }, // null = non si sa
  tv: { nome: 'TV', stato: {} }, // si comanda dalla sua app: qui non si finge di sapere se e' accesa
  sensore: { nome: 'Sensore porta o finestra', stato: { aperto: null } }, // null = non si sa, mai dato per chiuso
  movimento: { nome: 'Sensore di movimento', stato: { movimento: null } },
  sirena: { nome: 'Sirena', stato: { fuori: false } },
  centralina: { nome: 'Centralina Zigbee', stato: { fuori: false } }, // si legge soltanto
  modem: { nome: 'Modem', stato: { linea: null } }, // linea: null = non si sa
  bimby: { nome: 'Bimby', stato: { fase: null } }, // si legge soltanto
  termometro: { nome: 'Temperatura e umidità', stato: { temp: null, um: null } },
  alexa: { nome: 'Alexa', stato: {} }, // parla con Claude: qui si vedono le ultime richieste
  contatore: { nome: 'Misuratore di consumo', stato: { w: null } }, // si legge soltanto: non puo' spegnere nulla
}

// Cosa sta facendo il Bimby adesso. Le notifiche possono perdersi: una cottura vecchia non resta accesa per sempre.
export function bimbyFase({ fase, finisce, quando }, ora = Date.now()) {
  if (!fase || quando == null || fase === 'fermo') return 'fermo'
  if (fase === 'pausa') return ora - quando < 2 * 3600000 ? 'pausa' : 'fermo'
  if (fase === 'finito') return ora - quando < 15 * 60000 ? 'finito' : 'fermo'
  if (finisce && ora > finisce) return ora - finisce < 15 * 60000 ? 'finito' : 'fermo'
  return ora - quando < 6 * 3600000 ? 'cottura' : 'fermo'
}
export const secondiBimby = ({ finisce, restano }, fase, ora = Date.now()) =>
  fase === 'cottura' && finisce ? Math.max(0, Math.round((finisce - ora) / 1000)) : fase === 'pausa' ? restano ?? null : null

export const attivo = ({ tipo, stato }) => (tipo === 'tapparella' ? stato.pos > 0 : tipo === 'sensore' ? stato.aperto === true : tipo === 'movimento' ? stato.movimento === true : tipo === 'sirena' ? stato.suona === true || stato.corrente === false : tipo === 'centralina' ? stato.fuori === true : tipo === 'modem' ? stato.linea === false : tipo === 'bimby' ? bimbyFase(stato) !== 'fermo' : tipo === 'termometro' ? false : tipo === 'contatore' ? stato.w >= 5 : tipo === 'lavatrice' ? lavora(stato) : !!stato.on) // il modem si fa notare solo se qualcosa non va

// Elettrodomestici e sensori si guardano, non si comandano; la TV apre la sua app.
// Porta o finestra chiusa per certo: si segna in verde. Se non risponde non e' mai verde.
export const chiuso = ({ tipo, stato }) => tipo === 'sensore' && stato.aperto === false
export const comandabile = (x) => !['elettrodomestico', 'lavatrice', 'sensore', 'movimento', 'sirena', 'tv', 'modem', 'bimby', 'termometro', 'centralina', 'contatore', 'alexa'].includes(x.tipo)

// Sul telefono si apre l'app, sul computer (dove l'app non c'e') la pagina web.
export const fuori = (x, telefono) => (!['tv', 'elettrodomestico', 'lavatrice'].includes(x.tipo) || x.app !== 'SmartThings' ? null : telefono ? 'smartthings://' : 'https://my.smartthings.com/')

export const inverti = (x) => (x.tipo === 'tapparella' ? { pos: x.stato.pos > 0 ? 0 : 100 } : { on: !x.stato.on })

// Cosa si regola tenendo premuto un segno sulla casa 3D e scorrendo il dito. null = non ha una quantita'
export function manopola({ tipo, stato }) {
  if (tipo === 'luce' && stato.lum != null) return { min: 0, max: 100, passo: 1, v: stato.on ? stato.lum : 0, patch: (v) => (v ? { on: true, lum: v } : { on: false }), testo: (v) => (v ? `${v}%` : 'Spenta') }
  if (tipo === 'tapparella') return { min: 0, max: 100, passo: 5, v: stato.pos, patch: (pos) => ({ pos }), testo: (v) => (v === 0 ? 'Chiusa' : v === 100 ? 'Aperta' : `${v}%`) }
  if (tipo === 'clima' && stato.target != null && stato.modo !== 'Aria' && !stato.fuori) return { min: 16, max: 30, passo: 1, v: stato.target, patch: (target) => ({ on: true, target }), testo: gradi }
  return null
}

const gradi = (n) => `${String(n).replace('.', ',')}°`
export { gradi }
const conta = (n, d) => n.toLocaleString('it-IT', { maximumFractionDigits: d })
export const watt = (w) => `${conta(w, w < 10 ? 1 : 0)} W`
export const euro = (n) => (n > 0 && n < 0.01 ? 'meno di 1 cent' : n.toLocaleString('it-IT', { style: 'currency', currency: 'EUR' }))
export const kwh = (n) => `${conta(n, 2)} kWh`

// La scritta breve accanto al segno sulla casa in 3D; null = basta il segno.
export function scritta(x, tvAccesa) {
  const { tipo, stato } = x
  if (tipo === 'termometro') return stato.temp == null ? null : `${Math.round(stato.temp)}°`
  if (tipo === 'contatore') return stato.w == null ? null : stato.w < 1000 ? `${Math.round(stato.w)} W` : `${conta(stato.w / 1000, 1)} kW`
  if (tipo === 'tv') return tvAccesa ? 'Accesa' : null
  if (!attivo(x)) return null
  if (tipo === 'sensore') return 'Aperta'
  if (tipo === 'luce') return stato.lum == null ? null : `${stato.lum}%`
  if (tipo === 'tapparella') return stato.pos === 100 ? null : `${stato.pos}%`
  if (tipo === 'clima') return stato.modo === 'Aria' || stato.target == null ? null : gradi(stato.target)
  if (tipo === 'lavatrice') return stato.macchina === 'paused' || minuti(stato) == null ? null : `${minuti(stato)} min`
  return null
}

export function descrivi({ tipo, stato, ewelink, app, bimby, smartthings }) {
  if (tipo === 'lavatrice') {
    if (!smartthings) return 'Da collegare'
    if (stato.fuori) return 'Non in linea'
    if (!lavora(stato)) return stato.macchina == null ? 'In attesa dei dati' : stato.detersivo === 'empty' ? 'Detersivo vuoto' : 'Ferma'
    if (stato.macchina === 'paused') return 'In pausa'
    const m = minuti(stato)
    return [m != null && `${m} min`, nomeFase(stato.fase)].filter(Boolean).join(' · ') || 'In funzione'
  }
  if (tipo === 'bimby') {
    if (!bimby) return 'Da collegare'
    const fase = bimbyFase(stato), s = secondiBimby(stato, fase)
    if (fase === 'cottura') return [s != null && `${Math.ceil(s / 60)} min`, stato.temperatura != null && gradi(stato.temperatura)].filter(Boolean).join(' · ') || 'Sta cucinando'
    return fase === 'pausa' ? 'In pausa' : fase === 'finito' ? 'Pronto' : stato.collegato === false ? 'Non in ascolto' : 'Fermo'
  }
  if (tipo === 'contatore') return stato.w == null ? (ewelink ? 'Non risponde' : 'Da collegare') : watt(stato.w)
  if (tipo === 'termometro') return stato.temp == null ? (ewelink ? 'Non risponde' : 'Da collegare') : `${gradi(stato.temp)} · ${Math.round(stato.um)}%`
  if (tipo === 'sensore') return stato.aperto === null ? (ewelink ? 'Non risponde' : 'Da collegare') : stato.aperto ? 'Aperta' : 'Chiusa'
  if (tipo === 'movimento') return stato.movimento === null ? (ewelink ? 'Non risponde' : 'Da collegare') : stato.movimento ? 'Movimento' : 'Nessun movimento'
  if (tipo === 'sirena') return stato.fuori ? 'Non in linea' : !ewelink ? 'Da collegare' : stato.suona ? 'Sta suonando' : stato.corrente === false ? 'Senza corrente' : 'Pronta'
  if (tipo === 'centralina') return stato.fuori ? 'Non in linea' : stato.collegati == null ? 'In attesa dei dati' : stato.muti ? `${stato.muti} su ${stato.collegati} non rispondono` : 'In linea'
  if (tipo === 'modem') return stato.linea === false ? 'Internet non risulta' : stato.linea ? 'Internet funziona' : 'Wi-Fi di casa'
  if (tipo === 'alexa') return 'Di’ "casa nostra"'
  if (tipo === 'tv') return 'Telecomando'
  if (tipo === 'tapparella') return stato.pos === 0 ? 'Chiusa' : stato.pos === 100 ? 'Aperta' : `Aperta al ${stato.pos}%`
  if (tipo === 'elettrodomestico') return stato.fase
  if (tipo === 'clima' && stato.fuori) return 'Non in linea'
  if (!stato.on) return tipo === 'clima' ? 'Spento' : 'Spenta'
  if (tipo === 'luce') return stato.lum == null ? 'Accesa' : `${stato.lum}%` // da un interruttore: solo accesa o spenta
  if (tipo === 'clima') return stato.modo === 'Aria' ? 'Solo aria' : `${stato.modo} ${gradi(stato.target)}`
  return 'Accesa'
}

// Le prese restano fuori dagli scenari: potrebbero alimentare frigo o modem.
export const SCENARI = [
  { id: 'esco', nome: 'Esco', regole: { luce: { on: false }, clima: { on: false }, tapparella: { pos: 0 } } },
  { id: 'rientro', nome: 'Rientro', regole: { clima: { on: true }, tapparella: { pos: 100 } } },
  { id: 'notte', nome: 'Notte', regole: { luce: { on: false }, tapparella: { pos: 0 } } },
  { id: 'giorno', nome: 'Giorno', regole: { luce: { on: false }, tapparella: { pos: 100 } } },
]

export const comandiScenario = (casa, scenario) =>
  casa.dispositivi.flatMap((x) => {
    const patch = scenario.regole[x.tipo]
    const cambia = patch && Object.keys(patch).some((k) => x.stato[k] !== patch[k])
    return cambia ? [{ id: x.id, patch }] : []
  })

export const applica = (casa, comandi) => {
  const m = new Map(comandi.map((c) => [c.id, c.patch]))
  return {
    ...casa,
    dispositivi: casa.dispositivi.map((x) => (m.has(x.id) ? { ...x, stato: { ...x.stato, ...m.get(x.id) } } : x)),
  }
}

// Un interruttore a muro comanda una luce: si capisce dal nome. Se nella sua stanza c'e' una luce
// ancora da collegare ne prende il posto, cosi' resta anche nel 3D.
// la stanza che il nome lascia capire, per chi arriva da "Cerca dispositivi"
export function stanzaDalNome(nome, casa) {
  const id = /estern|balcon|terraz|fuori|giardin/i.test(nome) ? 'esterna' : STANZE.find(([r]) => r.test(nome))?.[1]
  return casa.stanze.find((s) => s.id === id)?.id
}

const STANZE = [[/camera|letto/i, 'camera'], [/bagno/i, 'bagno'], [/salott|soggiorn|sala/i, 'soggiorno']]
export function accogli(nome, casa) {
  const cerca = STANZE.find(([r]) => r.test(nome))?.[1]
  if (!cerca && !/luc|lamp|interrutt|switch/i.test(nome)) return null
  const stanza = casa.stanze.find((s) => s.id === cerca || s.nome.toLowerCase() === cerca)?.id
  const posto = stanza && casa.dispositivi.find((x) => x.tipo === 'luce' && x.app === 'Da collegare' && x.stanza === stanza && !x.tuya && !x.ewelink)
  return { tipo: 'luce', ...(stanza && { stanza }), pref: true, ...(posto && { id: posto.id, nome: posto.nome, punto: posto.punto, pref: posto.pref }) }
}

// Un dispositivo appena trovato puo' prendere il posto di uno gia' disegnato in casa: ecco quali, il piu' probabile per primo.
const PAROLE = [[/ingress|entrat|blindat/i, /ingress/i], [/camera|letto/i, /camera|letto/i], [/bagno/i, /bagno/i], [/salott|soggiorn|sala|cucina/i, /soggiorn/i]]
export function postiLiberi({ nome, tipo }, casa) {
  const liberi = casa.dispositivi.filter((x) => x.tipo === tipo && x.punto && !x.tuya && !x.ewelink && !x.hon)
  const r = PAROLE.find(([a]) => a.test(nome))?.[1], certo = liberi.filter((x) => r?.test(x.nome))
  return { liberi, scelto: certo.length === 1 ? certo[0].id : tipo === 'tapparella' && liberi.length === 1 ? liberi[0].id : '' }
}

export function riepilogo({ dispositivi }) {
  const n = (tipo) => dispositivi.filter((x) => x.tipo === tipo && attivo(x)).length
  const luci = n('luce')
  const clima = n('clima')
  const sensori = dispositivi.filter((x) => x.tipo === 'sensore'), aperte = n('sensore')
  return [
    luci === 0 ? 'Luci spente' : luci === 1 ? '1 luce accesa' : `${luci} luci accese`,
    dispositivi.some((x) => x.tipo === 'clima') && (clima === 0 ? 'clima spento' : clima === 1 ? '1 clima acceso' : `${clima} climi accesi`),
    // "tutto chiuso" solo se lo dicono tutti i sensori
    aperte ? (aperte === 1 ? '1 porta o finestra aperta' : `${aperte} porte o finestre aperte`) : sensori.length && sensori.every((x) => x.stato.aperto === false) && 'porte e finestre chiuse',
  ].filter(Boolean).join(', ')
}

export function statoStanza(casa, id) {
  const suoi = casa.dispositivi.filter((x) => x.stanza === id)
  const luci = suoi.filter((x) => x.tipo === 'luce')
  const tapparelle = suoi.filter((x) => x.tipo === 'tapparella')
  const temp = suoi.find((x) => x.tipo === 'clima' && x.stato.temp != null)?.stato.temp ?? null
  return {
    suoi,
    luci,
    accese: luci.filter(attivo).length,
    chiarore: Math.max(0, ...luci.filter(attivo).map((x) => x.stato.lum ?? 100)) / 100,
    apertura: tapparelle.length ? tapparelle.reduce((s, x) => s + x.stato.pos, 0) / tapparelle.length : null,
    temp,
  }
}

// Codice QR del Wi-Fi: il telefono dell'ospite lo inquadra e si collega.
const protetto = (t) => t.replace(/[\\;,:"]/g, '\\$&')
export const testoWifi = (rete, chiave) => `WIFI:T:${chiave ? 'WPA' : 'nopass'};S:${protetto(rete)};${chiave ? `P:${protetto(chiave)};` : ''};`

// La casa e' in rete se almeno un apparecchio risponde; se tacciono tutti (almeno 3) qualcosa non va.
export const lineaDi = (apparecchi) => {
  const noti = apparecchi.filter((a) => typeof a.online === 'boolean')
  return noti.some((a) => a.online) ? true : noti.length >= 3 ? false : null
}
