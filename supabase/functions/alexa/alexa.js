// Alexa di casa: funzioni pure, senza rete.
import { perAlexa } from '../bollette/conti.js'
import { lavora, minuti, nomeFase, nomeLivello } from '../smartthings/lavatrice.js'

// Alexa consegna la frase senza la prima parola: la si rimette leggendo il nome dell'intento (Dico_accendi).
export function frase(intento) {
  const testo = intento?.slots?.frase?.value?.trim() ?? ''
  const prima = intento?.name?.startsWith('Dico_') ? intento.name.slice(5).replaceAll('_', ' ').replace(/^perche$/, 'perché').replace(/^ce$/, "c'è").replace(/^quale sia$/, 'qual è') : ''
  return `${prima} ${testo}`.trim()
}

const pulito = (t) => t.replace(/[*_#`]/g, '').replace(/&/g, ' e ').replace(/[<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 1200)

// una risposta; se resta aperta, la frase dopo arriva intera senza dire di nuovo "Alexa"
export function parla(testo, { aperta = false, ricordi = [] } = {}) {
  const voce = (t) => ({ type: 'PlainText', text: t })
  return {
    version: '1.0',
    sessionAttributes: { ricordi: ricordi.slice(-6) },
    response: {
      outputSpeech: voce(pulito(testo)),
      shouldEndSession: !aperta,
      ...(aperta && {
        reprompt: { outputSpeech: voce('Ti serve altro?') },
        directives: [{ type: 'Dialog.ElicitSlot', slotToElicit: 'frase', updatedIntent: { name: 'Dico', confirmationStatus: 'NONE', slots: { frase: { name: 'frase', confirmationStatus: 'NONE' } } } }],
      }),
    },
  }
}

const COMANDATI = ['luce', 'presa', 'tapparella', 'clima']
const eCollegato = (x) => x.tuya || x.ewelink || x.hon
export const comandabile = (x) => COMANDATI.includes(x.tipo) && !!eCollegato(x)

// lo stato appena letto dagli apparecchi prende il posto di quello salvato
export function aggiorna(dispositivi, letti, daModulo) {
  return dispositivi.map((x) => {
    const s = x.tuya ?? x.ewelink, v = s && letti.find((d) => d.id === s.id), k = v?.canali?.find((c) => c.canale === s.canale)
    if (!k) return x
    const stato = { ...x.stato }
    for (const n of ['on', 'lum', 'aperto']) if (k[n] !== undefined) stato[n] = k[n]
    if (k.pos !== undefined) stato.pos = daModulo(k.pos, x.corsa)
    if (k.aria) Object.assign(stato, k.aria)
    if (k.contatore) Object.assign(stato, k.contatore)
    return { ...x, stato, ...(v.online === false && { muto: true }) }
  })
}

const bucato = (s, ora) => {
  if (s.fuori || s.macchina == null) return 'non in linea: di solito è spenta'
  const livelli = `detersivo: ${nomeLivello(s.detersivo).toLowerCase()}, ${(s.secondaTipo ?? 'ammorbidente').toLowerCase()}: ${nomeLivello(s.seconda).toLowerCase()}`
  if (!lavora(s, ora)) return `ferma, ${livelli}`
  const m = minuti(s, ora)
  return `${s.macchina === 'paused' ? 'in pausa' : 'sta lavorando'}${nomeFase(s.fase) ? `, fase ${nomeFase(s.fase).toLowerCase()}` : ''}${m != null ? `, mancano ${m} minuti` : ''}, ${livelli}`
}

// la casa raccontata in poche righe a Claude (niente indirizzi, chiavi o codici dei produttori)
export function racconto({ dispositivi, stanze, allarme, tv, meteo, adesso, energia, consumi }) {
  const st = (id) => stanze.find((s) => s.id === id)?.nome ?? id
  const righe = dispositivi.flatMap((x) => {
    const s = x.stato ?? {}, com = comandabile(x) ? ` [id ${x.id}]` : ''
    const come = x.muto ? 'non risponde'
      : x.tipo === 'luce' || x.tipo === 'presa' ? (eCollegato(x) ? (s.on ? 'accesa' + (s.lum != null ? ` al ${s.lum}%` : '') : 'spenta') : 'non collegata')
      : x.tipo === 'tapparella' ? `aperta al ${s.pos}%`
      : x.tipo === 'clima' ? (s.on ? `acceso, ${s.modo} ${s.target} gradi` : 'spento')
      : x.tipo === 'sensore' ? (s.aperto == null ? 'non risponde' : s.aperto ? 'aperta' : 'chiusa')
      : x.tipo === 'termometro' ? (s.temp == null ? 'non risponde' : `${s.temp} gradi, umidità ${s.um}%`)
      : x.tipo === 'lavatrice' ? bucato(s, adesso)
      : x.tipo === 'contatore' ? (s.w == null ? 'non risponde' : `${Math.round(s.w)} watt adesso, ${s.oggi} kWh oggi, ${s.mese} questo mese`)
      : null
    return come ? [`- ${x.nome} (${x.tipo}, ${st(x.stanza)}${x.detto ? `; detto anche: ${x.detto}` : ''})${com}: ${come}`] : []
  })
  return [
    `Adesso sono le ${new Date(adesso).toLocaleString('it-IT', { timeZone: 'Europe/Rome', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}.`,
    ...righe,
    `- TV: ${tv?.accesa ? 'accesa' + (tv.app ? ` su ${tv.app}` : '') : 'stato non noto, forse spenta: i comandi si mandano comunque'}`,
    `- Allarme di casa: ${allarme === 'spento' ? 'disinserito' : allarme === 'inserito' ? 'inserito' : 'in corso'}`,
    ...(meteo ? [`- Previsione fuori adesso: ${meteo.temp} gradi`] : []),
    ...perAlexa(energia, dispositivi.find((x) => x.tipo === 'contatore' && !x.muto), consumi, adesso),
  ].join('\n')
}

export const ISTRUZIONI = `Sei Claude, l'assistente vocale di una casa, e parli attraverso un Echo. Rispondi sempre e solo in italiano parlato, senza elenchi, simboli o link: di norma una o due frasi, al massimo cinque se la domanda lo richiede.
Il testo arriva dal riconoscimento vocale e può contenere errori: interpreta con buon senso. "Apri" o "attiva" una luce vuol dire accenderla, "chiudi" spegnerla. Salotto e soggiorno sono la stessa stanza.
Ogni apparecchio può avere altri nomi, indicati con "detto anche": valgono come il suo nome.
Una richiesta può avere più parti: per ognuna metti il comando, oppure scrivila in "non_fatto". Non saltarne mai una in silenzio. Se non è chiaro quale apparecchio intende, chiedilo in "risposta".
In "risposta" va solo ciò che si pronuncia. Puoi dire di aver acceso, spento o cambiato qualcosa solo se in questa stessa chiamata c'è il comando. Se un apparecchio è già come richiesto manda comunque il comando.
Per lo stato della casa usa solo i dati qui sotto; se un dato manca dillo.
La lavasciuga si può solo guardare. Porte e finestre hanno solo un sensore: non si aprono né a voce né dall'app. L'allarme a voce si può solo inserire: per disinserirlo, per la sirena o il tasto panico rispondi che si fa dall'app, senza mettere "inserisci_allarme".
Per spesa, corrente e bollette usa le cifre già pronte, dette in euro. È misurata solo la lavatrice: per la spesa di oggi di tutta la casa di' prima quanto ha speso la lavatrice, poi la stima di un giorno normale, chiarendo che è una stima. Se chiede solo della lavatrice dai solo quella.
Non hai internet: per notizie, risultati o prezzi di oggi dillo in una frase.`

export const STRUMENTO = {
  name: 'casa',
  description: 'Risponde alla persona e, se serve, comanda gli apparecchi. Si usa sempre, anche per una semplice domanda. Tutti i comandi della richiesta stanno in una sola chiamata.',
  input_schema: {
    type: 'object', required: ['parti', 'risposta'],
    properties: {
      parti: { type: 'array', items: { type: 'string' }, description: 'Non si pronuncia. Le parti della richiesta, una per voce, con gli id degli apparecchi scelti' },
      apparecchi: { type: 'array', items: { type: 'object', required: ['id'], properties: {
        id: { type: 'string' }, on: { type: 'boolean', description: 'luci e clima' }, lum: { type: 'integer', description: 'luminosità 1-100, solo se la luce la mostra' },
        pos: { type: 'integer', description: 'tapparella: 0 chiusa, 50 metà, 100 aperta' }, target: { type: 'integer', description: 'clima, gradi 16-30' }, modo: { type: 'string', enum: ['Caldo', 'Freddo', 'Auto', 'Secco', 'Aria'] } } } },
      tv: { type: 'object', properties: { accesa: { type: 'boolean' }, muto: { type: 'boolean' }, volume: { type: 'integer', description: 'volume preciso 0-60' }, app: { type: 'string', enum: ['Netflix', 'YouTube', 'Prime Video', 'Disney+'] }, tasto: { type: 'string', enum: ['HOME', 'BACK', 'PLAY_BACK', 'CHUP', 'CHDOWN', 'VOLUP', 'VOLDOWN'] } } },
      inserisci_allarme: { type: 'boolean' },
      non_fatto: { type: 'string', description: 'Solo se salti una parte: una frase completa da pronunciare che comincia con "Non", per esempio "Non ho trovato la luce della cantina". Altrimenti lascia vuoto' },
      risposta: { type: 'string', description: 'La frase da pronunciare, in italiano, valida se i comandi riescono' },
    },
  },
}

export const comanda = (q) => (Array.isArray(q?.apparecchi) && q.apparecchi.length > 0) || comandiTv(q?.tv).length > 0 || q?.inserisci_allarme === true
// dice di aver fatto qualcosa senza aver mandato nessun comando?
export const millanta = (q) => !comanda(q) && /\b(?:ho|abbiamo) (?:\w+ )?(?:acces|spent|apert|chius|impostat|mess|abbassat|alzat|inserit|attivat|disattivat)[oaie]\b|^fatto\b/i.test(q?.risposta ?? '')

// cio' che si pronuncia: prima gli errori veri, poi le parti saltate
export function esito(q, falliti = []) {
  const manca = (q?.non_fatto ?? '').trim().replace(/[.\s]+$/, '')
  const aggiunta = manca && (/^non\b/i.test(manca) ? ` ${manca[0].toUpperCase()}${manca.slice(1)}.` : ` Non ho fatto questa parte: ${manca}.`)
  if (falliti.length) return `Non sono riuscito con ${falliti.join(' e ')}.${aggiunta}`
  const detto = (q?.risposta ?? '').trim() || (comanda(q) ? 'Fatto.' : 'Non ho capito, puoi ripetere?')
  return manca && comanda(q) && !/\bnon\b/i.test(detto) ? detto + aggiunta : detto
}
// l'allarme si inserisce solo se lo si e' chiesto davvero: "disinserisci" non deve mai inserirlo
export const chiedeAllarme = (domanda, ricordi = []) => {
  const nega = /\b(?:disins|disatt|disarm|spegn|spent|togli|tolt|leva|ferma|non )/i, parla = /allarme|antifurto/i
  if (nega.test(domanda)) return false
  if (parla.test(domanda)) return true
  const prima = ricordi.filter((r) => r.role === 'user').at(-1)?.content ?? ''
  return /^(?:s[iì]|ok|va bene|certo|conferm)/i.test(domanda.trim()) && parla.test(prima) && !nega.test(prima)
}
export const soloNome = (t) => /^(?:apri|chiama|avvia|lancia)?\s*casa nostra$/i.test(t.trim())

const APP = { Netflix: 'FUNCTIONS_NETFLIX', YouTube: 'FUNCTIONS_YOUTUBE', 'Prime Video': 'FUNCTIONS_AMAZON', 'Disney+': 'DISNEY' }
export function comandiTv(t) {
  if (!t) return []
  const c = []
  if (typeof t.accesa === 'boolean') c.push({ accesa: t.accesa })
  if (Number.isInteger(t.volume)) c.push({ volume: Math.min(60, Math.max(0, t.volume)) })
  if (typeof t.muto === 'boolean') c.push({ muto: t.muto })
  if (APP[t.app]) c.push({ tasto: APP[t.app] })
  if (['HOME', 'BACK', 'PLAY_BACK', 'CHUP', 'CHDOWN', 'VOLUP', 'VOLDOWN'].includes(t.tasto)) c.push({ tasto: t.tasto })
  return c
}

// solo valori sensati, qualunque cosa scriva il modello
export function correggi(x, a) {
  if (!x || !comandabile(x)) return null
  const n = (v, min, max) => (Number.isFinite(v) ? Math.round(Math.min(max, Math.max(min, v))) : undefined)
  if (x.tipo === 'tapparella') { const pos = n(a.pos ?? (typeof a.on === 'boolean' ? (a.on ? 100 : 0) : undefined), 0, 100); return pos === undefined ? null : { pos } }
  const p = {}
  if (typeof a.on === 'boolean') p.on = a.on
  if (x.tipo === 'clima') {
    if (n(a.target, 16, 30) !== undefined) p.target = n(a.target, 16, 30)
    if (['Caldo', 'Freddo', 'Auto', 'Secco', 'Aria'].includes(a.modo)) p.modo = a.modo
  } else if (n(a.lum, 1, 100) !== undefined) p.lum = n(a.lum, 1, 100)
  if (p.on === undefined && Object.keys(p).length) p.on = true
  return Object.keys(p).length ? p : null
}
