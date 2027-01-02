// I conti della corrente: dalle voci di una bolletta a quanto costa un kWh, un giorno, un mese. Funzioni pure.
const G = 864e5
const due = (n) => Math.round(n * 100) / 100
const somma = (l, f = (x) => x) => l.reduce((s, x) => s + f(x), 0)
export const giorniFra = (dal, al) => Math.round((Date.parse(al) - Date.parse(dal)) / G) + 1
const data = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s ?? '') && !Number.isNaN(Date.parse(s))

// dalle voci lette nel PDF alla bolletta da conservare. I totali li fa il codice; se non tornano lo dice.
export function componi({ fornitore, emessa, dal, al, mesi = [], voci = [], iva = 0, totale, canone = 0, pagare }) {
  if (!data(dal) || !data(al) || !(totale > 0) || dal > al) return null
  const v = voci.filter((x) => Number.isFinite(x?.importo)), di = (tipo) => due(somma(v.filter((x) => x.tipo === tipo), (x) => x.importo)), gruppo = (g) => due(somma(v.filter((x) => x.gruppo === g && x.tipo !== 'una_tantum'), (x) => x.importo))
  const m = mesi.filter((x) => /^\d{4}-\d{2}$/.test(x?.mese) && x.kwh >= 0).map(({ mese, kwh }) => ({ mese, kwh })), kwh = due(somma(m, (x) => x.kwh))
  const b = {
    id: `${dal}_${al}`, fornitore: String(fornitore ?? '').slice(0, 40), emessa: data(emessa) ? emessa : null, dal, al, mesi: m, kwh,
    consumo: di('consumo'), fissa: di('fissa'), energia: gruppo('energia'), rete: gruppo('rete'), oneri: gruppo('oneri'),
    extra: v.filter((x) => x.tipo === 'una_tantum').map(({ nome, importo }) => ({ nome: String(nome).slice(0, 60), importo })), iva: due(iva), totale: due(totale), canone: due(canone ?? 0), pagare: due(pagare ?? totale + (canone ?? 0)),
  }
  const fa = b.consumo + b.fissa + somma(b.extra, (x) => x.importo) + b.iva
  b.torna = kwh > 0 && b.consumo > 0 && Math.abs(fa - b.totale) < 0.06 && Math.abs(b.totale + b.canone - b.pagare) < 0.06
  return b
}

// IVA vera della bolletta (di solito 10%), senza farsi confondere da cio' che ne e' esente
const conIva = (b) => 1 + (b.iva > 0 ? [0.1, 0.22].reduce((x, y) => (Math.abs(b.iva / (b.consumo + b.fissa + somma(b.extra, (e) => e.importo)) - y) < Math.abs(b.iva / (b.consumo + b.fissa + somma(b.extra, (e) => e.importo)) - x) ? y : x)) : 0)
export const perKwh = (b) => (b.kwh > 0 ? Math.round((b.consumo / b.kwh) * conIva(b) * 1e4) / 1e4 : null)
// la bolletta divisa in due, IVA compresa: quel che dipende da quanto usi e quel che paghi comunque
export const divisa = (b) => ({ consumo: due(b.consumo * conIva(b)), fissa: due(b.fissa * conIva(b)) })
export const ordinate = (energia) => [...(energia?.bollette ?? [])].sort((a, b) => (a.al < b.al ? 1 : -1))

const oggiRoma = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(t)

// tutto quello che serve a schermo e ad Alexa. null se non c'e' nessuna bolletta
export function analisi(energia, adesso) {
  const lista = ordinate(energia), u = lista[0]
  if (!u) return null
  const g = giorniFra(u.dal, u.al), d = divisa(u), oggi = oggiRoma(adesso)
  const giorno = { kwh: u.kwh / g, consumo: d.consumo / g, fissa: d.fissa / g, totale: (d.consumo + d.fissa) / g }
  const passati = Math.max(0, giorniFra(u.al, oggi) - 1) // i giorni non ancora in bolletta, oggi compreso
  const pezzi = [...lista].reverse().flatMap((b) => b.mesi.map((m) => {
    const primo = `${m.mese}-01`, ultimo = new Date(Date.UTC(+m.mese.slice(0, 4), +m.mese.slice(5), 0)).toISOString().slice(0, 10)
    return { ...m, parziale: b.dal > primo || b.al < ultimo, euro: due(m.kwh * (perKwh(b) ?? 0)) }
  }))
  // un mese a cavallo di due bollette e' uno solo
  const mesi = pezzi.reduce((l, m) => { const c = l.find((x) => x.mese === m.mese); if (c) Object.assign(c, { kwh: due(c.kwh + m.kwh), euro: due(c.euro + m.euro), parziale: false }); else l.push(m); return l }, []).sort((a, b) => (a.mese < b.mese ? -1 : 1))
  return { ultima: u, prezzo: energia.prezzo ?? perKwh(u), giorno, passati, finora: due(passati * giorno.totale), kwhFinora: Math.round(passati * giorno.kwh), daQuando: new Date(Date.parse(u.al) + G).toISOString().slice(0, 10), mesi, divisa: d }
}

// "1 euro e 53", come si dice a voce
export function aVoce(n) {
  const c = Math.round(n * 100), e = Math.floor(c / 100), r = c % 100
  if (!c) return n > 0 ? 'meno di un centesimo' : 'zero'
  const cent = `${r === 1 ? 'un centesimo' : `${r} centesimi`}`
  return !e ? cent : `${e === 1 ? 'un euro' : `${e} euro`}${r ? ` e ${r}` : ''}`
}

const giornoDetto = (s) => new Date(s + 'T12:00:00Z').toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Rome' })
const num = (n) => String(Math.round(n * 100) / 100).replace('.', ',')
// le righe per Claude: conti gia' fatti, cosi' non deve calcolare. consumi = [{ giorno, kwh }] della lavatrice
export function perAlexa(energia, contatore, consumi, adesso) {
  const a = analisi(energia, adesso), p = a?.prezzo ?? energia?.prezzo
  if (!p) return ['- Corrente: nessuna bolletta caricata, prezzo non noto']
  const s = contatore?.stato, spesa = (k) => `${num(k)} kWh, cioè ${aVoce(k * p)}`, ieri = consumi?.find((c) => c.giorno === oggiRoma(adesso - G))
  const righe = ['SPESA DELLA CORRENTE (conti già fatti, non ricalcolare)', `- Un kWh costa ${aVoce(p)}, tasse comprese`]
  if (s?.oggi != null) righe.push(`- MISURATO, solo la lavatrice: oggi ${spesa(s.oggi)}${ieri ? `; ieri ${spesa(Number(ieri.kwh))}` : ''}${s.mese != null ? `; questo mese ${spesa(s.mese)}` : ''}`)
  if (a) {
    const u = a.ultima
    righe.push(`- STIMA di tutta la casa (non misurata, media dell'ultima bolletta): un giorno normale costa circa ${aVoce(a.giorno.totale)}, di cui ${aVoce(a.giorno.fissa)} di quote fisse; circa ${num(a.giorno.kwh)} kWh al giorno`)
    if (a.passati) righe.push(`- STIMA non ancora in bolletta: dal ${giornoDetto(a.daQuando)} a oggi circa ${Math.round(a.finora)} euro`)
    righe.push(`- Ultima bolletta: dal ${giornoDetto(u.dal)} al ${giornoDetto(u.al)}, ${num(u.kwh)} kWh, ${aVoce(u.pagare)}${u.canone ? ` canone TV compreso (${aVoce(u.canone)})` : ''}`)
    for (const b of ordinate(energia).slice(1, 4)) righe.push(`- Bolletta precedente: dal ${giornoDetto(b.dal)} al ${giornoDetto(b.al)}, ${num(b.kwh)} kWh, ${aVoce(b.pagare)}${b.canone ? ` canone TV compreso (${aVoce(b.canone)})` : ''}`)
  }
  return righe
}

// quanto ha consumato oggi il misuratore: a cavallo di mezzanotte puo' dare ancora il numero di ieri
export const buono = (oggi, ieri, minuti) => Number.isFinite(oggi) && oggi >= 0 && !(minuti < 40 && ieri > 0.02 && oggi >= ieri)

export const VOCI = {
  name: 'bolletta', description: 'Le voci lette nella bolletta della luce, copiate senza sommare né arrotondare.',
  input_schema: { type: 'object', required: ['e_luce', 'dal', 'al', 'mesi', 'voci', 'iva', 'totale', 'pagare'], properties: {
    e_luce: { type: 'boolean', description: 'true solo se è una bolletta di energia elettrica' },
    fornitore: { type: 'string' }, emessa: { type: 'string', description: 'data della fattura, AAAA-MM-GG' }, dal: { type: 'string', description: 'primo giorno di consumo fatturato, AAAA-MM-GG' }, al: { type: 'string', description: 'ultimo giorno di consumo fatturato, AAAA-MM-GG' },
    mesi: { type: 'array', description: 'kWh di energia per ogni mese, senza le perdite', items: { type: 'object', required: ['mese', 'kwh'], properties: { mese: { type: 'string', description: 'AAAA-MM' }, kwh: { type: 'number' } } } },
    voci: { type: 'array', description: 'ogni riga con un importo, IVA esclusa. Mai righe di totale, IVA o canone TV', items: { type: 'object', required: ['nome', 'importo', 'tipo', 'gruppo'], properties: {
      nome: { type: 'string' }, importo: { type: 'number' },
      tipo: { type: 'string', enum: ['consumo', 'fissa', 'una_tantum'], description: 'consumo = prezzo in €/kWh (anche perdite, accise); fissa = al mese, al giorno o per kW; una_tantum = deposito, attivazione, conguagli, bonus, sconti' },
      gruppo: { type: 'string', enum: ['energia', 'rete', 'oneri', 'altro'] } } } },
    iva: { type: 'number' }, totale: { type: 'number', description: 'totale bolletta senza canone TV' }, canone: { type: 'number', description: 'somma delle rate del canone TV, 0 se non ci sono' }, pagare: { type: 'number', description: 'totale da pagare' } } },
}
