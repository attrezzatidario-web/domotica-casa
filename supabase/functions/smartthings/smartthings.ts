// Dialogo con SmartThings (API ufficiale). Nessuna chiave qui: arrivano dai segreti di Supabase.
import { comandoLavatrice, leggiLavatrice } from './lavatrice.js'

type Conf = { id: string; segreto: string; ritorno: string; rete?: typeof fetch }
export type Chiavi = { at: string; at_scade: string; rt: string }
const API = 'https://api.smartthings.com'
export const PERMESSI = 'r:devices:* x:devices:*'

// deno-lint-ignore no-explicit-any
type Stato = Record<string, any>
const leggi = (s: Stato, capacita: string, voce: string) => s?.[capacita]?.[voce]?.value ?? null

const APP: [RegExp, string][] = [[/netflix/i, 'Netflix'], [/youtube/i, 'YouTube'], [/prime|amazon/i, 'Prime Video'], [/disney/i, 'Disney+'], [/spotify/i, 'Spotify'], [/raiplay/i, 'RaiPlay']]
const nomeApp = (n: string | null) => APP.find(([r]) => r.test(n ?? ''))?.[1] ?? null

// tasti del telecomando ammessi
const TASTI = ['UP', 'DOWN', 'LEFT', 'RIGHT', 'OK', 'BACK', 'HOME', 'MUTE', 'CHUP', 'CHDOWN', 'PLAY_BACK', 'FUNCTIONS_NETFLIX', 'FUNCTIONS_YOUTUBE', 'FUNCTIONS_AMAZON', 'DISNEY']

// dal lungo elenco di SmartThings alle poche cose che servono nell'app
export function sunto(d: Stato, s: Stato, online: boolean) {
  const base = { id: d.deviceId, nome: d.label ?? d.name ?? 'Dispositivo', online }
  const capacita = (d.components?.[0]?.capabilities ?? []).map((c: Stato) => c.id)
  if (capacita.includes('washerOperatingState')) return { ...base, tipo: 'lavatrice' }
  if (capacita.includes('tvChannel') || capacita.includes('samsungvd.mediaInputSource')) {
    return { ...base, tipo: 'tv', accesa: leggi(s, 'switch', 'switch') === 'on', volume: leggi(s, 'audioVolume', 'volume'), muto: leggi(s, 'audioMute', 'mute') === 'muted', app: nomeApp(leggi(s, 'tvChannel', 'tvChannelName')), sorgenti: leggi(s, 'samsungvd.mediaInputSource', 'supportedInputSourcesMap') ?? [] }
  }
  return { ...base, tipo: 'altro' }
}

// solo i comandi previsti: dall'app non si puo' mandare altro
export function comando(c: Stato): Stato | null {
  const uno = (capability: string, command: string, ...a: unknown[]) => ({ component: 'main', capability, command, arguments: a })
  if (c?.lavatrice) return comandoLavatrice(c.lavatrice)
  // la TV ignora i tasti volume del telecomando: ascolta solo il comando dedicato
  if (c?.tasto === 'VOLUP' || c?.tasto === 'VOLDOWN') return uno('audioVolume', c.tasto === 'VOLUP' ? 'volumeUp' : 'volumeDown')
  if (TASTI.includes(c?.tasto)) return uno('samsungvd.remoteControl', 'send', c.tasto, 'PRESS_AND_RELEASED')
  if (typeof c?.sorgente === 'string' && /^\w{1,20}$/.test(c.sorgente)) return uno('samsungvd.mediaInputSource', 'setInputSource', c.sorgente)
  if (typeof c?.accesa === 'boolean') return uno('switch', c.accesa ? 'on' : 'off')
  if (Number.isInteger(c?.volume) && c.volume >= 0 && c.volume <= 100) return uno('audioVolume', 'setVolume', c.volume)
  if (typeof c?.muto === 'boolean') return uno('audioMute', c.muto ? 'mute' : 'unmute')
  return null
}

export function smartthings({ id, segreto, ritorno, rete = fetch }: Conf) {
  async function gettoni(campi: Record<string, string>): Promise<Chiavi> {
    const r = await rete(API + '/oauth/token', {
      method: 'POST', signal: AbortSignal.timeout(15000),
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json', Authorization: 'Basic ' + btoa(`${id}:${segreto}`) },
      body: new URLSearchParams({ ...campi, client_id: id }),
    })
    if (!r.ok) throw Object.assign(new Error('SmartThings chiede di collegare di nuovo l’account'), { http: 409, codice: r.status })
    const j = await r.json()
    return { at: j.access_token, rt: j.refresh_token, at_scade: new Date(Date.now() + j.expires_in * 1000).toISOString() }
  }
  async function chiedi(at: string, via: string, corpo?: unknown) {
    const r = await rete(API + '/v1' + via, {
      method: corpo ? 'POST' : 'GET', signal: AbortSignal.timeout(12000),
      headers: { Authorization: 'Bearer ' + at, Accept: 'application/json', ...(corpo ? { 'Content-Type': 'application/json' } : {}) },
      ...(corpo ? { body: JSON.stringify(corpo) } : {}),
    })
    if (!r.ok) {
      const testo = { 409: 'Il dispositivo non accetta il comando adesso', 422: 'Il dispositivo non accetta questo comando', 429: 'Troppe richieste a SmartThings, riprova fra poco' }[r.status]
      throw Object.assign(new Error(testo ?? 'SmartThings non risponde'), { http: 502, codice: r.status })
    }
    return r.json()
  }
  return {
    paginaAccesso: (stato: string) => `${API}/oauth/authorize?${new URLSearchParams({ client_id: id, scope: PERMESSI, response_type: 'code', redirect_uri: ritorno, state: stato })}`.replaceAll('+', '%20'),
    primaChiave: (code: string) => gettoni({ grant_type: 'authorization_code', code, redirect_uri: ritorno }),
    rinnova: (rt: string) => gettoni({ grant_type: 'refresh_token', refresh_token: rt }),
    async dispositivi(at: string) {
      const { items = [] } = await chiedi(at, '/devices')
      return Promise.all(items.map(async (d: Stato) => {
        const [stato, salute] = await Promise.allSettled([chiedi(at, `/devices/${d.deviceId}/status`), chiedi(at, `/devices/${d.deviceId}/health`)])
        const s = stato.status === 'fulfilled' ? stato.value.components?.main ?? {} : {}
        return { ...sunto(d, s, salute.status === 'fulfilled' && salute.value.state === 'ONLINE'), capacita: Object.keys(s) }
      }))
    },
    // quale dispositivo e' la lavatrice: si cerca una volta, poi si ricorda
    async cercaLavatrice(at: string) {
      const { items = [] } = await chiedi(at, '/devices')
      return items.find((d: Stato) => sunto(d, {}, false).tipo === 'lavatrice')?.deviceId ?? null
    },
    async lavatrice(at: string, d: string) {
      const [s, salute] = await Promise.all([chiedi(at, `/devices/${encodeURIComponent(d)}/status`), chiedi(at, `/devices/${encodeURIComponent(d)}/health`).catch(() => null)])
      return leggiLavatrice(s.components?.main ?? {}, salute?.state === 'ONLINE')
    },
    comanda: (at: string, dispositivo: string, c: Stato) => chiedi(at, `/devices/${encodeURIComponent(dispositivo)}/commands`, { commands: [c] }),
  }
}
