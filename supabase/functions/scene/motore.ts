// Regole di scene e allarme: funzioni pure, senza rete.
import { alModulo } from './corsa.js'
import { inFascia } from './fascia.js'
export type Quando = { tipo: 'sensore'; id: string } | { tipo: 'orario'; ora: string; giorni: number[] } | { tipo: 'tasto' }
export type Azione =
  | { tipo: 'dispositivo'; id: string; patch: Record<string, unknown> }
  | { tipo: 'sirena'; id: string }
  | { tipo: 'notifica'; testo: string }
  | { tipo: 'allarme'; inserito: boolean }
export type Scena = { id: string; nome: string; attiva: boolean; quando: Quando; solo?: 'inserito' | 'spento'; fascia?: { dalle: string; alle: string; giorni: number[]; tranne?: boolean }; azioni: Azione[] }
export type Allarme = { sensori: string[]; sirene: string[]; uscita: number; ingresso: number; vacanza?: boolean; luci?: string[] }
export type Regole = { scene: Scena[]; allarme: Allarme }
export type Stato = { fase: 'spento' | 'inserito' | 'ingresso' | 'scattato'; dal?: number; scade?: number; causa?: string; suonata?: number }

export const VUOTE: Regole = { scene: [], allarme: { sensori: [], sirene: [], uscita: 30, ingresso: 30 } }
const limita = (n: unknown) => Math.min(60, Math.max(0, Math.round(Number(n) || 0))) // il server aspetta al massimo un minuto

export function oraDiRoma(quando: number) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' }).formatToParts(quando).map((x) => [x.type, x.value]))
  return { ora: `${p.hour}:${p.minute}`, data: `${p.year}-${p.month}-${p.day}`, giorno: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(p.weekday) + 1 }
}

const vale = (s: Scena, st: Stato) => s.attiva && (!s.solo || (s.solo === 'inserito') === (st.fase !== 'spento'))
export const sceneDelSensore = (r: Regole, id: string, st: Stato, adesso = Date.now()) => r.scene.filter((s) => vale(s, st) && inFascia(s.fascia, adesso) && s.quando.tipo === 'sensore' && s.quando.id === id)

// le scene a orario che partono in questo minuto e non sono ancora partite
export function sceneDellOra(r: Regole, adesso: number, fatte: Record<string, string>, st: Stato) {
  const { ora, data, giorno } = oraDiRoma(adesso), segno = `${data} ${ora}`
  return r.scene.filter((s) => vale(s, st) && s.quando.tipo === 'orario' && s.quando.ora === ora && s.quando.giorni.includes(giorno) && fatte[s.id] !== segno).map((s) => ({ scena: s, segno }))
}

export const inserisci = (a: Allarme, adesso: number): Stato => ({ fase: 'inserito', dal: adesso + limita(a.uscita) * 1000 })
export const SPENTO: Stato = { fase: 'spento' }

// un sensore e' scattato: cosa diventa l'allarme e cosa fare
export function scatta(a: Allarme, st: Stato, sensore: string, adesso: number): { stato: Stato; fai: 'niente' | 'attendi' | 'suona' } {
  const niente = { stato: st, fai: 'niente' as const }
  if (!a.sensori.includes(sensore) || st.fase === 'spento' || adesso < (st.dal ?? 0)) return niente
  if (st.fase === 'inserito') {
    const ritardo = limita(a.ingresso)
    return ritardo ? { stato: { ...st, fase: 'ingresso', scade: adesso + ritardo * 1000, causa: sensore }, fai: 'attendi' } : { stato: { ...st, fase: 'scattato', causa: sensore, suonata: adesso }, fai: 'suona' }
  }
  // gia' scattato: se continua a muoversi qualcosa, dopo un minuto suona di nuovo
  if (st.fase === 'scattato' && adesso - (st.suonata ?? 0) > 60000) return { stato: { ...st, suonata: adesso }, fai: 'suona' }
  return niente
}
export const scaduto = (st: Stato, adesso: number): Stato | null => (st.fase === 'ingresso' && adesso >= (st.scade ?? 0) ? { ...st, fase: 'scattato', suonata: adesso } : null)

// come si comanda un dispositivo: a quale funzione chiedere e cosa. null = non si puo'
// deno-lint-ignore no-explicit-any
export function richiesta(x: any, patch: Record<string, any>): { funzione: string; corpo: Record<string, unknown> } | null {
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

// il sensore e' davvero scattato? aperto o in movimento adesso, oppure da pochissimo
// deno-lint-ignore no-explicit-any
export function confermato(letto: any, adesso: number) {
  if (!letto) return false
  if (letto.canali?.some((c: any) => c.aperto === true || c.movimento === true)) return true
  return !!letto.scattato && adesso - letto.scattato < 60000
}
