import { ewelink, hon, tuya } from './server.js'

// Il ponte porta i comandi ai dispositivi veri. Chi non ha un collegamento resta simulato.
const SERVIZI = { ewelink, tuya, hon }
const servizio = (x) => Object.keys(SERVIZI).find((s) => x[s])
export const collegato = (x) => !!servizio(x)

// Trascinando la luminosita' si manda solo l'ultimo valore.
const inAttesa = new Map()
const conCalma = (id, fai, ms = 350) =>
  new Promise((si, no) => {
    const prima = inAttesa.get(id)
    if (prima) { clearTimeout(prima.t); prima.si() }
    inAttesa.set(id, { si, t: setTimeout(() => { inAttesa.delete(id); fai().then(si, no) }, ms) })
  })

export async function invia(comandi, dispositivi) {
  const giri = comandi.flatMap(({ id, patch }) => {
    const x = dispositivi.find((d) => d.id === id), s = x && servizio(x)
    if (!s) return []
    // il clima manda sempre lo stato completo: toccando in fretta gradi e modalita' non si perde nulla
    if (s === 'hon') {
      const { on, target, modo } = { ...x.stato, ...patch }
      return [conCalma(id, () => hon({ azione: 'comando', id: x.hon.id, on, ...(on && { target, modo }) }), 700).catch((e) => { throw Object.assign(e, { id }) })]
    }
    if (patch.pos !== undefined) return [conCalma(id, () => SERVIZI[s]({ azione: 'comando', id: x[s].id, canale: x[s].canale, pos: patch.pos })).catch((e) => { throw Object.assign(e, { id }) })]
    const { on, lum } = patch
    const regola = s === 'tuya' && lum !== undefined && lum !== x.stato.lum
    if (on === undefined && !regola) return []
    const fai = () => SERVIZI[s]({ azione: 'comando', id: x[s].id, canale: x[s].canale, on, ...(regola && { lum }) })
    return [(regola ? conCalma(id, fai) : fai()).catch((e) => { throw Object.assign(e, { id }) })]
  })
  const falliti = (await Promise.allSettled(giri)).filter((r) => r.status === 'rejected').map((r) => r.reason)
  return { falliti: falliti.map((e) => e.id), errore: falliti[0]?.message }
}

// ferma la tapparella dov'e': la posizione vera arriva con la lettura dopo
export const ferma = (x) => ewelink({ azione: 'comando', id: x.ewelink.id, canale: x.ewelink.canale, pos: 'ferma' })

export async function statiVeri(dispositivi) {
  const usati = Object.keys(SERVIZI).filter((s) => dispositivi.some((x) => x[s]))
  const esiti = await Promise.allSettled(usati.map((s) => SERVIZI[s]({ azione: 'dispositivi' })))
  return esiti.flatMap((r, i) => r.status === 'rejected' ? [] : dispositivi.flatMap((x) => {
    const mio = x[usati[i]]
    const v = mio && r.value.dispositivi.find((d) => d.id === mio.id)
    const k = v?.canali.find((c) => c.canale === mio.canale)
    if (!k) return []
    const patch = {}
    if (k.clima) {
      const nuovo = { ...k.clima, fuori: v.online === false }
      for (const n of Object.keys(nuovo)) if (nuovo[n] !== (x.stato[n] ?? (n === 'fuori' ? false : undefined))) patch[n] = nuovo[n]
      return Object.keys(patch).length ? [{ id: x.id, patch }] : []
    }
    if (k.movimento !== undefined) {
      const movimento = v.online === false ? null : k.movimento
      return movimento === x.stato.movimento ? [] : [{ id: x.id, patch: { movimento } }]
    }
    if (k.sirena) return !!x.stato.fuori === (v.online === false) ? [] : [{ id: x.id, patch: { fuori: v.online === false } }]
    if (k.aperto !== undefined) {
      const aperto = v.online === false ? null : k.aperto
      return aperto === x.stato.aperto ? [] : [{ id: x.id, patch: { aperto } }]
    }
    if (k.pos !== undefined) return k.pos === x.stato.pos ? [] : [{ id: x.id, patch: { pos: k.pos } }]
    if (k.on !== x.stato.on) patch.on = k.on
    if (k.lum !== undefined && k.lum !== x.stato.lum) patch.lum = k.lum
    return Object.keys(patch).length ? [{ id: x.id, patch }] : []
  }))
}
