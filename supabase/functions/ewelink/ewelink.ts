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

// Tapparelle: ogni famiglia ha i suoi nomi. Per noi 0 = chiusa e 100 = aperta; il nome della voce fa da canale.
type Pos = number | 'ferma'
const scegli = (p: Pos, chiudi: unknown, apri: unknown, ferma: unknown, meta: (n: number) => unknown) => (p === 'ferma' ? ferma : p === 0 ? chiudi : p === 100 ? apri : meta(p))
export const TAPPARELLE: Record<string, { pos: (v: number) => number; comando: (p: Pos) => unknown }> = {
  setclose: { pos: (v) => 100 - v, comando: (p) => scegli(p, { switch: 'off' }, { switch: 'on' }, { switch: 'pause' }, (n) => ({ setclose: 100 - n })) },
  curPercent: { pos: (v) => 100 - v, comando: (p) => scegli(p, { curtainAction: 'close' }, { curtainAction: 'open' }, { curtainAction: 'pause' }, (n) => ({ openPercent: 100 - n })) },
  percentageControl: { pos: (v) => 100 - v, comando: (p) => scegli(p, { electromotor: 2 }, { electromotor: 0 }, { electromotor: 1 }, (n) => ({ percentageControl: 100 - n })) },
  currLocation: { pos: (v) => v, comando: (p) => scegli(p, { motorTurn: 2 }, { motorTurn: 1 }, { motorTurn: 0 }, (n) => ({ location: n })) },
}
const UNO = new Set([77, 78, 81, 107, 112, 128, 130, 138, 160, 190, 209, 268, 276, 277]) // dichiarano 4 uscite ma ne hanno una

const CENTRALINE = new Set([66, 168, 243])
let detto = false
const CONTATORI = new Set([7054]) // misuratori senza interruttore (MINI-ZB1GP): le uscite che dichiarano non esistono

// deno-lint-ignore no-explicit-any
function canali(p: any, uiid?: number) {
  const doppio = 'workMode' in p && 'currLocation' in p // relè doppio: tapparella solo in modalità motore
  const t = Object.keys(TAPPARELLE).find((n) => typeof p[n] === 'number' && (n !== 'currLocation' || !doppio || p.workMode === 2))
  if (t) return [{ canale: t, pos: Math.min(100, Math.max(0, Math.round(TAPPARELLE[t].pos(p[t])))) }]
  if (typeof p.human === 'number') return [{ canale: null, movimento: p.human === 1 }]
  // sirena: impostazioni e stato; suona solo con la prova chiesta a mano (test: true)
  if ('alarmType' in p && 'startAlarm' in p) {
    const a = p.alarmSetting
    return [{
      canale: null, sirena: true, suona: p.alarmType !== 'none',
      ...(p.powerExternalState && { corrente: p.powerExternalState === 'on' }),
      ...(a && { impostazioni: { suono: !!a.voice, luce: !!a.light, melodia: a.alertSound, volume: a.volume, durata: a.duration } }),
    }]
  }
  // centralina Zigbee (ZBBridge): si legge e basta
  if (CENTRALINE.has(uiid!) && !detto) console.log('voci centralina', Object.keys(p).join(' '), detto = true) // solo i nomi, una volta
  if (CENTRALINE.has(uiid!)) return [{ canale: null, centralina: { ...(p.fwVersion && { firmware: String(p.fwVersion) }), ...(typeof p.rssi === 'number' && { segnale: p.rssi }) } }]
  // tutto in centesimi: volt, ampere, watt e kWh
  if (CONTATORI.has(uiid!)) {
    const c = (x: unknown) => { const n = Number(x); return x == null || !Number.isFinite(n) ? null : n / 100 }, limiti = p.overload_00 ?? {}, soglia = (l: any) => (l?.en ? c(l.val) : null)
    return [{ canale: null, contatore: { w: c(p.power), v: c(p.voltage), a: c(p.current), oggi: c(p.dayKwh), ieri: c(p.yesterdayKwh), mese: c(p.monthKwh), totale: c(p.totalKwh), segnale: p.subDevRssi ?? null, firmware: p.fwVersion ? String(p.fwVersion) : null, maxA: soglia(limiti.maxC), maxW: soglia(limiti.maxAP), minV: soglia(limiti.minV), maxV: soglia(limiti.maxV) } }]
  }
  // termometri: le famiglie nuove (uiid 7000 e oltre) mandano i valori in centesimi
  if (p.temperature !== undefined && p.humidity !== undefined && !p.switches && !p.switch) {
    const v = (x: unknown) => { const n = parseFloat(String(x)); return Number.isFinite(n) ? Math.round(((uiid ?? 0) >= 7000 ? n / 100 : n) * 10) / 10 : null }
    return [{ canale: null, aria: { temp: v(p.temperature), um: v(p.humidity) } }]
  }
  if (uiid === 102) return [{ canale: null, aperto: p.switch === 'on' }] // sensore porta Wi-Fi
  if (typeof p.lock === 'number' && !p.switches && !p.switch) return [{ canale: null, aperto: p.lock === 1 }] // 1 = aperta, 0 = chiusa
  // deno-lint-ignore no-explicit-any
  if (p.switches) return p.switches.slice(0, UNO.has(uiid!) ? 1 : undefined).map((s: any) => ({ canale: s.outlet, on: s.switch === 'on' }))
  return p.switch ? [{ canale: null, on: p.switch === 'on' }] : []
}

export type Sirena = { suono: boolean; luce: boolean; melodia: string; volume: number; durata: number }
export const sirenaValida = (s: Sirena) => !!s && typeof s.suono === 'boolean' && typeof s.luce === 'boolean' && /^alarm\d{1,2}$/.test(s.melodia)
  && Number.isInteger(s.volume) && s.volume >= 0 && s.volume <= 3 && Number.isInteger(s.durata) && s.durata >= 1 && s.durata <= 900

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
      const cose = (d.thingList ?? []).filter((t: any) => t.itemType === 1 || t.itemType === 2)
      // quanti apparecchi Zigbee passano dalla centralina, e quanti di loro non rispondono
      const zigbee = cose.map((c: any) => c.itemData).filter((x: any) => x.extra?.uiid >= 1000)
      return cose.map(({ itemData: x }: any) => ({
        id: x.deviceid, nome: x.name, marca: x.brandName, modello: x.productModel, uiid: x.extra?.uiid, online: x.online,
        canali: canali(x.params ?? {}, x.extra?.uiid).map((c: any) => (c.centralina ? { ...c, centralina: { ...c.centralina, collegati: zigbee.length, muti: zigbee.filter((z: any) => z.online === false).length } } : c)),
        // quando un sensore e' scattato l'ultima volta
        ...(Number(x.params?.trigTime) > 0 && { scattato: Number(x.params.trigTime) }),
        ...(typeof x.params?.battery === 'number' && { batteria: Math.min(100, Math.max(0, Math.round(x.params.battery))) }),
      }))
    },
    sirena: (k: Chiavi, id: string, s: Sirena, prova = false) =>
      chiama(k.regione, 'POST', '/v2/device/thing/status', {
        type: 1, id, params: { alarmSetting: { duration: s.durata, light: s.luce, voice: s.suono, volume: s.volume, alertSound: s.melodia, test: prova === true } },
      }, 'Bearer ' + k.at),
    comando: (k: Chiavi, id: string, canale: number | string | null, r: { on?: boolean; pos?: number | 'ferma' }) =>
      chiama(k.regione, 'POST', '/v2/device/thing/status', {
        type: 1, id, params: typeof canale === 'string' ? TAPPARELLE[canale].comando(r.pos!) : canale === null ? { switch: r.on ? 'on' : 'off' } : { switches: [{ outlet: canale, switch: r.on ? 'on' : 'off' }] },
      }, 'Bearer ' + k.at),
  }
}
