// Dialogo con eWeLink (API v2). Nessuna chiave qui: arrivano dai segreti di Supabase.
export type Chiavi = { regione: string; at: string; at_scade: string; rt: string }
type Conf = { appid: string; segreto: string; ritorno: string; rete?: typeof fetch }

const DOMINI: Record<string, string> = {
  eu: 'https://eu-apia.coolkit.cc', us: 'https://us-apia.coolkit.cc', as: 'https://as-apia.coolkit.cc', cn: 'https://cn-apia.coolkit.cn',
}

export async function firma(messaggio: string, segreto: string) {
  const t = new TextEncoder()
  const k = await crypto.subtle.importKey('raw', t.encode(segreto), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('HMAC', k, t.encode(messaggio)))))
}
export const caso = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => 'abcdefghijklmnopqrstuvwxyz012345'[b & 31]).join('')

export function ewelink({ appid, segreto, ritorno, rete = fetch }: Conf) {
  async function chiama(regione: string, metodo: string, via: string, corpo: unknown, auth: string) {
    if (!DOMINI[regione]) throw new Error('Regione eWeLink sconosciuta')
    const r = await rete(DOMINI[regione] + via, {
      method: metodo,
      headers: { 'Content-Type': 'application/json', 'X-CK-Appid': appid, 'X-CK-Nonce': caso(8), Authorization: auth },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
      signal: AbortSignal.timeout(10000),
    })
    const j = await r.json().catch(() => ({}))
    if (!r.ok || j.error) throw Object.assign(new Error(`eWeLink ha risposto ${j.error || r.status}${j.msg ? `: ${j.msg}` : ''}`), { codice: j.error || r.status })
    return j.data
  }
  const conFirma = async (regione: string, via: string, corpo: unknown) =>
    chiama(regione, 'POST', via, corpo, 'Sign ' + (await firma(JSON.stringify(corpo), segreto)))

  return {
    async paginaAccesso(stato: string) {
      const seq = String(Date.now())
      return 'https://c2ccdn.coolkit.cc/oauth/index.html?' + new URLSearchParams({
        clientId: appid, seq, authorization: await firma(`${appid}_${seq}`, segreto), redirectUrl: ritorno, grantType: 'authorization_code', state: stato, nonce: caso(8),
      })
    },
    async primaChiave(code: string, regione: string): Promise<Chiavi> {
      const d = await conFirma(regione, '/v2/user/oauth/token', { code, redirectUrl: ritorno, grantType: 'authorization_code' })
      return { regione, at: d.accessToken, at_scade: new Date(d.atExpiredTime).toISOString(), rt: d.refreshToken }
    },
    async rinnova(k: Chiavi): Promise<Chiavi> {
      const d = await conFirma(k.regione, '/v2/user/refresh', { rt: k.rt })
      return { regione: k.regione, at: d.at, at_scade: new Date(Date.now() + 29 * 864e5).toISOString(), rt: d.rt }
    },
    async dispositivi(k: Chiavi) {
      const d = await chiama(k.regione, 'GET', '/v2/device/thing?num=0', undefined, 'Bearer ' + k.at)
      return (d.thingList ?? []).filter((t: any) => t.itemType === 1 || t.itemType === 2).map(({ itemData: x }: any) => ({
        id: x.deviceid, nome: x.name, marca: x.brandName, modello: x.productModel, online: x.online,
        // sensori porta/finestra: lock 1 = aperta, 0 = chiusa
        canali: typeof x.params?.lock === 'number' && !x.params.switches && !x.params.switch ? [{ canale: null, aperto: x.params.lock === 1 }] : x.params?.switches?.map((s: any) => ({ canale: s.outlet, on: s.switch === 'on' })) ?? (x.params?.switch ? [{ canale: null, on: x.params.switch === 'on' }] : []),
      }))
    },
    comando: (k: Chiavi, id: string, canale: number | null, on: boolean) =>
      chiama(k.regione, 'POST', '/v2/device/thing/status', {
        type: 1, id, params: canale === null ? { switch: on ? 'on' : 'off' } : { switches: [{ outlet: canale, switch: on ? 'on' : 'off' }] },
      }, 'Bearer ' + k.at),
  }
}
