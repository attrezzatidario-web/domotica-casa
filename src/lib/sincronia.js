// Piu' copie dell'app aperte sulla stessa casa: ognuna salva solo quello che ha cambiato lei.
// Si scrive solo se la versione sul server e' quella che si conosce; altrimenti si rilegge, si unisce e si riprova.
export function uguale(a, b) {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false
  const k = Object.keys(a).filter((x) => a[x] !== undefined), n = Object.keys(b).filter((x) => b[x] !== undefined)
  return k.length === n.length && k.every((x) => uguale(a[x], b[x]))
}

// i campi cambiati da me (base -> mio) sopra a quelli del server; "stato" si confronta voce per voce
function campi(base, mio, loro) {
  const r = { ...loro }
  for (const k of new Set([...Object.keys(base), ...Object.keys(mio)])) {
    if (uguale(base[k], mio[k])) continue
    if (k === 'stato' && base.stato && mio.stato && loro.stato && base.tipo === mio.tipo) r.stato = campi(base.stato, mio.stato, loro.stato)
    else if (mio[k] === undefined) delete r[k]
    else r[k] = mio[k]
  }
  return r
}
function elenco(base, mio, loro) {
  const per = (l) => new Map(l.map((x) => [x.id, x])), b = per(base), m = per(mio), l = per(loro)
  return [
    ...loro.filter((x) => m.has(x.id) || !b.has(x.id)).map((x) => (b.has(x.id) && m.has(x.id) ? campi(b.get(x.id), m.get(x.id), x) : x)),
    ...mio.filter((x) => !b.has(x.id) && !l.has(x.id)),
  ]
}
// la pianta l'app non la modifica mai: vale sempre quella del server
export const unisci = (base, mio, loro) => (!base || !mio || uguale(base, mio) ? loro : { ...loro, dispositivi: elenco(base.dispositivi, mio.dispositivi, loro.dispositivi), stanze: elenco(base.stanze, mio.stanze, loro.stanze), ...(!uguale(base.meteo, mio.meteo) && { meteo: mio.meteo }), ...(!uguale(base.energia, mio.energia) && { energia: mio.energia }) })

// leggi() -> { dati, versione } | null; scrivi(dati, nuova, conosciuta) -> versione scritta | null se nel frattempo e' cambiata
export function creaSincronia({ leggi, scrivi, attuale, imposta, pausa = () => new Promise((r) => setTimeout(r, 60)) }) {
  let base = null, versione = null, al = null
  const mie = new Set()
  const arriva = (dati, v) => {
    if (mie.has(Date.parse(v)) && base) return // e' l'eco di un mio salvataggio
    const prima = base
    base = dati; versione = v
    imposta((c) => { const n = unisci(prima, c, dati); return uguale(n, c) ? c : n })
  }
  const rileggi = async () => { const r = await leggi(); if (!r) return false; if (r.versione !== versione || !uguale(r.dati, base)) { mie.delete(Date.parse(r.versione)); arriva(r.dati, r.versione) } return true }
  const giro = async () => {
    for (let n = 0; n < 6; n++) {
      const mio = attuale()
      if (!mio || uguale(mio, base)) return true
      if (versione) {
        const nuova = new Date().toISOString()
        mie.add(Date.parse(nuova))
        const v = await scrivi(mio, nuova, versione)
        if (v) { base = mio; versione = v; continue }
        mie.delete(Date.parse(nuova))
      }
      if (!(await rileggi())) return false
      await pausa()
    }
    return false
  }
  return {
    arriva, rileggi,
    parti(dati, v = null) { base = dati; versione = v },
    daSalvare: (c) => !uguale(c, base),
    salva: () => (al ??= giro().finally(() => { al = null })),
  }
}
