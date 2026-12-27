// Parte senza rete del collegamento al Bimby: legge le notifiche di cottura.
export type Cottura = {
  stato: 'cottura' | 'pausa' | 'finito' | 'fermo'
  ricetta: string | null
  passo: string | null
  finisce: number | null // istante in cui finisce (ms), se sta cuocendo
  restano: number | null // secondi rimasti, se in pausa
  temperatura: number | null
  obiettivo: number | null
  messaggio: string | null
  quando: number
}

type Dati = Record<string, unknown>

export function contenuto(data: unknown): Dati | null {
  if (!data || typeof data !== 'object') return null
  const d = data as Dati
  if ('deviceId' in d) return d
  for (const chiave of ['cookingActivity', 'remoteMonitoringInfo']) {
    const v = d[chiave]
    if (v && typeof v === 'object') return v as Dati
    if (typeof v === 'string') try { return JSON.parse(v) } catch { return null }
  }
  return null
}

const primo = (d: Dati, ...chiavi: string[]) => chiavi.map((c) => d[c]).find((v) => v !== undefined && v !== null && v !== '') ?? null
const testo = (v: unknown) => (v === null ? null : String(v).slice(0, 200))
function numero(v: unknown) {
  if (v === null || !/\d/.test(String(v))) return null
  const n = parseFloat(String(v).replace(',', '.'))
  return Number.isFinite(n) ? n : null
}
function istante(v: unknown) {
  if (v === null) return null
  const s = String(v).trim()
  if (/^\d+$/.test(s)) return Number(s) > 1e12 ? Number(s) : Number(s) * 1000
  const t = Date.parse(s)
  return Number.isNaN(t) ? null : t
}
const STATI: Record<string, Cottura['stato']> = { RUNNING: 'cottura', PAUSED: 'pausa', DONE: 'finito' }

export function cottura(d: Dati, adesso: number): Cottura {
  const stato = STATI[String(primo(d, 'state') ?? '').toUpperCase()] ?? 'fermo'
  const durata = numero(primo(d, 'remainingDuration'))
  const fine = istante(primo(d, 'endTimestamp', 'completedDate', 'completedTimestamp'))
  return {
    stato,
    ricetta: testo(primo(d, 'leadingText', 'leadingInfoText', 'infoText')),
    passo: testo(primo(d, 'trailingText', 'trailingInfoText')),
    finisce: stato === 'cottura' ? (fine ?? (durata === null ? null : adesso + durata * 1000)) : null,
    restano: stato === 'pausa' ? durata : null,
    temperatura: numero(primo(d, 'primaryInfo')),
    obiettivo: numero(primo(d, 'secondaryInfo')),
    messaggio: testo(primo(d, 'messageBody', 'messageTitle')),
    quando: adesso,
  }
}
