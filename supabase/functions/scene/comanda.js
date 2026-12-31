import { alModulo } from './corsa.js'

// come si comanda un dispositivo: a quale funzione chiedere e cosa. null = non si puo'
export function richiesta(x, patch) {
  if (x.hon) {
    const { on, target, modo } = { ...x.stato, ...patch }
    return { funzione: 'hon', corpo: { azione: 'comando', id: x.hon.id, on: !!on, ...(on && { target, modo }) } }
  }
  const s = x.tuya ? 'tuya' : x.ewelink ? 'ewelink' : null
  if (!s) return null
  const base = { azione: 'comando', id: x[s].id, canale: x[s].canale }
  if (patch.pos !== undefined) return s === 'ewelink' ? { funzione: s, corpo: { ...base, pos: alModulo(patch.pos, x.corsa) } } : null
  if (typeof patch.on !== 'boolean') return null
  return { funzione: s, corpo: { ...base, on: patch.on, ...(s === 'tuya' && patch.on && patch.lum !== undefined && x.stato.lum != null && { lum: patch.lum }) } }
}
