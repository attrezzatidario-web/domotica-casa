// Dialogo con Tuya / SmartLife. Nessuna chiave qui: arrivano dai segreti di Supabase.
type Conf = { id: string; segreto: string; base?: string; rete?: typeof fetch }
type Firma = { id: string; segreto: string; t: string; nonce: string; metodo: string; via: string; corpo?: string; token?: string; intestazioni?: string }

const esa = (b: ArrayBuffer) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('')
const testo = new TextEncoder()

export async function firma({ id, segreto, t, nonce, metodo, via, corpo = '', token = '', intestazioni = '' }: Firma) {
  const impronta = esa(await crypto.subtle.digest('SHA-256', testo.encode(corpo)))
  const k = await crypto.subtle.importKey('raw', testo.encode(segreto), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const daFirmare = id + token + t + nonce + [metodo, impronta, intestazioni, via].join('\n')
  return esa(await crypto.subtle.sign('HMAC', k, testo.encode(daFirmare))).toUpperCase()
}

const pct = (v: number, min: number, max: number) => Math.max(1, Math.min(100, Math.round(((v - min) / (max - min)) * 99) + 1))
const valore = (p: number, min: number, max: number) => Math.round(min + ((p - 1) / 99) * (max - min))
const oggetto = (v: any) => (typeof v === 'string' ? JSON.parse(v || '{}') : v ?? {})

export function leggi(stato: { code: string; value: any }[]) {
  const s = Object.fromEntries(stato.map((x) => [x.code, x.value]))
  if ('switch_led' in s) {
    let lum = 100
    if (s.work_mode === 'colour' && s.colour_data_v2) lum = pct(oggetto(s.colour_data_v2).v ?? 1000, 10, 1000)
    else if ('bright_value_v2' in s) lum = pct(s.bright_value_v2, 10, 1000)
    else if ('bright_value' in s) lum = pct(s.bright_value, 25, 255)
    return [{ canale: 'switch_led', tipo: 'luce', on: !!s.switch_led, lum }]
  }
  return Object.keys(s).filter((c) => /^switch(_\d)?$/.test(c)).map((c) => ({ canale: c, tipo: 'presa', on: !!s[c] }))
}

export function comandiLuminosita(stato: { code: string; value: any }[], lum: number) {
  const s = Object.fromEntries(stato.map((x) => [x.code, x.value]))
  if (s.work_mode === 'colour' && s.colour_data_v2) return [{ code: 'colour_data_v2', value: { ...oggetto(s.colour_data_v2), v: valore(lum, 10, 1000) } }]
  if ('bright_value_v2' in s) return [{ code: 'bright_value_v2', value: valore(lum, 10, 1000) }]
  if ('bright_value' in s) return [{ code: 'bright_value', value: valore(lum, 25, 255) }]
  return []
}

export function tuya({ id, segreto, base = 'https://openapi.tuyaeu.com', rete = fetch }: Conf) {
  let gettone = { valore: '', scade: 0 }
  async function manda(metodo: string, via: string, dati?: unknown, token = '') {
    const corpo = dati === undefined ? '' : JSON.stringify(dati), t = String(Date.now()), nonce = crypto.randomUUID().replaceAll('-', '')
    const r = await rete(base + via, {
      method: metodo,
      headers: { client_id: id, t, nonce, sign_method: 'HMAC-SHA256', sign: await firma({ id, segreto, t, nonce, metodo, via, corpo, token }), ...(token && { access_token: token }), ...(corpo && { 'Content-Type': 'application/json' }) },
      body: corpo || undefined,
      signal: AbortSignal.timeout(10000),
    })
    const j = await r.json().catch(() => ({}))
    if (!j.success) throw Object.assign(new Error(messaggio(j.code ?? r.status, j.msg)), { codice: j.code })
    return j.result
  }
  async function chiama(metodo: string, via: string, dati?: unknown) {
    for (let giro = 0; ; giro++) {
      if (gettone.scade < Date.now()) {
        const g = await manda('GET', '/v1.0/token?grant_type=1')
        gettone = { valore: g.access_token, scade: Date.now() + (g.expire_time - 60) * 1000 }
      }
      try { return await manda(metodo, via, dati, gettone.valore) } catch (e: any) {
        if (giro || ![1010, 1011].includes(e.codice)) throw e
        gettone.scade = 0
      }
    }
  }
  return {
    async dispositivi() {
      const r = await chiama('GET', '/v1.0/iot-01/associated-users/devices?size=50')
      return (r.devices ?? []).map((d: any) => ({ id: d.id, nome: d.name, online: !!d.online, canali: leggi(d.status ?? []) }))
    },
    async comando(dispositivo: string, canale: string, patch: { on?: boolean; lum?: number }) {
      const via = `/v1.0/iot-03/devices/${encodeURIComponent(dispositivo)}`
      const commands: { code: string; value: unknown }[] = []
      if (typeof patch.on === 'boolean') commands.push({ code: canale, value: patch.on })
      if (typeof patch.lum === 'number') commands.push(...comandiLuminosita(await chiama('GET', via + '/status'), patch.lum))
      if (commands.length) await chiama('POST', via + '/commands', { commands })
    },
  }
}

function messaggio(codice: number, msg?: string) {
  if (codice === 28841002) return 'La prova gratuita Tuya è scaduta: va rinnovata su platform.tuya.com'
  if (codice === 2001) return 'Il dispositivo non è in linea'
  return `Tuya ha risposto ${codice}${msg ? `: ${msg}` : ''}`
}
