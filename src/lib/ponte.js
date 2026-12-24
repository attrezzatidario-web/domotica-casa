import { ewelink } from './server.js'

// Il ponte porta i comandi ai dispositivi veri. Chi non ha un collegamento resta simulato.
export const collegato = (x) => !!x.ewelink

export async function invia(comandi, dispositivi) {
  const giri = comandi.flatMap(({ id, patch }) => {
    const x = dispositivi.find((d) => d.id === id)
    return x?.ewelink && 'on' in patch ? [ewelink({ azione: 'comando', id: x.ewelink.id, canale: x.ewelink.canale, on: patch.on }).catch((e) => { throw Object.assign(e, { id }) })] : []
  })
  const falliti = (await Promise.allSettled(giri)).filter((r) => r.status === 'rejected').map((r) => r.reason)
  return { falliti: falliti.map((e) => e.id), errore: falliti[0]?.message }
}

export async function statiVeri(dispositivi) {
  if (!dispositivi.some(collegato)) return []
  const { dispositivi: veri } = await ewelink({ azione: 'dispositivi' })
  return dispositivi.flatMap((x) => {
    const canale = x.ewelink && veri.find((v) => v.id === x.ewelink.id)?.canali.find((k) => k.canale === x.ewelink.canale)
    return canale && canale.on !== x.stato.on ? [{ id: x.id, patch: { on: canale.on } }] : []
  })
}
