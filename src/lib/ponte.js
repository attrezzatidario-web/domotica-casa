import { alModulo, daModulo } from '../../supabase/functions/scene/corsa.js'
import { lineaDi } from './casa.js'
import { bimby, ewelink, hon, lavatrice, tuya } from './server.js'

// Il ponte porta i comandi ai dispositivi veri. Chi non ha un collegamento resta simulato.
const SERVIZI = { ewelink, tuya, hon, bimby, smartthings: lavatrice }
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
    if (patch.pos !== undefined) return [conCalma(id, () => SERVIZI[s]({ azione: 'comando', id: x[s].id, canale: x[s].canale, pos: alModulo(patch.pos, x.corsa) })).catch((e) => { throw Object.assign(e, { id }) })]
    // la sirena riceve sempre tutte le impostazioni insieme
    if (patch.impostazioni) return [conCalma(id, () => ewelink({ azione: 'sirena', id: x.ewelink.id, impostazioni: patch.impostazioni })).catch((e) => { throw Object.assign(e, { id }) })]
    const { on, lum } = patch
    const regola = s === 'tuya' && lum !== undefined && lum !== x.stato.lum
    if (on === undefined && !regola) return []
    const fai = () => SERVIZI[s]({ azione: 'comando', id: x[s].id, canale: x[s].canale, on, ...(regola && { lum }) })
    return [(regola ? conCalma(id, fai) : fai()).catch((e) => { throw Object.assign(e, { id }) })]
  })
  const falliti = (await Promise.allSettled(giri)).filter((r) => r.status === 'rejected').map((r) => r.reason)
  return { falliti: falliti.map((e) => e.id), errore: falliti[0]?.message }
}

// fa suonare la sirena per prova, o prova a zittirla
export const prova = (x, suona) => ewelink({ azione: 'prova', id: x.ewelink.id, suona, impostazioni: x.stato.impostazioni })

// ferma la tapparella dov'e': la posizione vera arriva con la lettura dopo
export const ferma = (x) => ewelink({ azione: 'comando', id: x.ewelink.id, canale: x.ewelink.canale, pos: 'ferma' })

export async function statiVeri(dispositivi) {
  const usati = Object.keys(SERVIZI).filter((s) => dispositivi.some((x) => x[s]))
  const esiti = await Promise.allSettled(usati.map((s) => SERVIZI[s]({ azione: 'dispositivi' })))
  const linea = lineaDi(esiti.flatMap((r) => (r.status === 'fulfilled' ? r.value.dispositivi : [])))
  const modem = linea === null ? [] : dispositivi.filter((x) => x.tipo === 'modem' && x.stato.linea !== linea).map((x) => ({ id: x.id, patch: { linea } }))
  return modem.concat(esiti.flatMap((r, i) => r.status === 'rejected' ? [] : dispositivi.flatMap((x) => {
    const mio = x[usati[i]]
    // della centralina ce n'e' una sola: la si riconosce dal tipo, senza scriverne il codice
    const v = mio && r.value.dispositivi.find((d) => (x.tipo === 'centralina' ? d.canali[0]?.centralina : d.id === mio.id))
    const k = v?.canali.find((c) => c.canale === mio.canale)
    if (!k) return []
    const patch = cambiati(x, v, k)
    // la batteria e' del dispositivo, non del canale; se non e' in linea resta l'ultima letta
    if (v.batteria !== undefined && v.batteria !== x.stato.batteria) patch.batteria = v.batteria
    return Object.keys(patch).length ? [{ id: x.id, patch }] : []
  })))
}

function cambiati(x, v, k) {
  if (k.bimby) return Object.fromEntries(Object.entries(k.bimby).filter(([n, val]) => val !== (x.stato[n] ?? null)))
  if (k.lavatrice) return Object.fromEntries(Object.entries(k.lavatrice).filter(([n, val]) => val !== (x.stato[n] ?? null)))
  if (k.contatore) return Object.fromEntries(Object.entries(v.online === false ? { w: null, a: null, v: null } : k.contatore).filter(([n, val]) => val !== (x.stato[n] ?? null)))
  if (k.clima) {
    const nuovo = { ...k.clima, fuori: v.online === false }
    return Object.fromEntries(Object.entries(nuovo).filter(([n, val]) => val !== (x.stato[n] ?? (n === 'fuori' ? false : undefined))))
  }
  const uno = (nome, valore) => (valore === x.stato[nome] ? {} : { [nome]: valore })
  if (k.aria) {
    const nuovo = v.online === false ? { temp: null, um: null } : k.aria
    return Object.fromEntries(Object.entries(nuovo).filter(([n, val]) => val !== x.stato[n]))
  }
  if (k.movimento !== undefined) return uno('movimento', v.online === false ? null : k.movimento)
  if (k.centralina) return Object.fromEntries(Object.entries({ fuori: v.online === false, ...k.centralina }).filter(([n, val]) => val !== (x.stato[n] ?? (n === 'fuori' ? false : undefined))))
  if (k.sirena) {
    const nuovo = { fuori: v.online === false, suona: !!k.suona, ...(k.corrente !== undefined && { corrente: k.corrente }), ...(k.impostazioni && { impostazioni: k.impostazioni }) }
    const uguale = (n, val) => (n === 'impostazioni' ? Object.keys(val).every((c) => val[c] === x.stato[n]?.[c]) : val === (x.stato[n] ?? false))
    return Object.fromEntries(Object.entries(nuovo).filter(([n, val]) => !uguale(n, val)))
  }
  if (k.aperto !== undefined) return uno('aperto', v.online === false ? null : k.aperto)
  if (k.pos !== undefined) return uno('pos', daModulo(k.pos, x.corsa))
  return { ...uno('on', k.on), ...(k.lum !== undefined && uno('lum', k.lum)) }
}
