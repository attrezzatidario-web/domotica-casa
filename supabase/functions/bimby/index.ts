// Il Bimby avvisa l'app Cookidoo con delle notifiche: il server si presenta come un altro
// telefono dello stesso account e le ascolta, cosi' funziona anche con tutto spento in casa.
// Non e' un collegamento ufficiale e si puo' solo leggere.
import { createClient } from 'npm:@supabase/supabase-js@2.58.0'
import { Buffer } from 'node:buffer'
import pr from 'npm:@eneris/push-receiver@4.4.0'
import decifraMod from 'npm:@eneris/push-receiver@4.4.0/dist/utils/decrypt.js'
import protosMod from 'npm:@eneris/push-receiver@4.4.0/dist/protos.js'
import { contenuto, cottura, type Cottura } from './bimby.ts'

// deno-lint-ignore no-explicit-any
type Q = any
const PushReceiver: Q = (pr as Q).PushReceiver
const decifra: Q = (decifraMod as Q).default ?? decifraMod
const mcs: Q = ((protosMod as Q).default ?? protosMod).mcs_proto

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
const APP = 'https://attrezzatidario-web.github.io'
const testate = { 'Access-Control-Allow-Origin': APP, 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS', Vary: 'Origin' }
const rispondi = (dati: unknown, status = 200) => Response.json(dati, { status, headers: testate })

// Identificativi pubblici dell'app Cookidoo per Android (non sono segreti).
const FIREBASE = { apiKey: 'AIzaSyCPyZm8EAdpVhWhNLFv3cOw_Kx4iNxR_E4', appId: '1:447648593759:android:ebfbf2b01378844b', projectId: 'cookidoo-app', messagingSenderId: '447648593759' }
const CIAM = 'https://ciam.prod.cookidoo.vorwerk-digital.com'
const RITORNO = 'com.vorwerk.cookidoo://code-grant'
const SITO = 'https://cookidoo.it'
const NAVIGATORE = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36'

type Memoria = { auth?: { accesso: string; rinnovo: string; scade: number }; push?: Q; visti?: string[]; telefono?: string; registrato?: { token: string; t: number }; dopo?: number }
type Visibile = { cottura?: Cottura | null; collegato?: boolean; errore?: string | null; ascolto?: number; ricevute?: number; ignorate?: number }

async function leggi() {
  const { data, error } = await db.from('bimby').select('memoria, stato').eq('id', 1).single()
  if (error) throw new Error(error.message)
  return { memoria: data.memoria as Memoria, stato: data.stato as Visibile }
}
const scrivi = async (campi: { memoria?: Memoria; stato?: Visibile }) => {
  const { error } = await db.from('bimby').update(campi).eq('id', 1)
  if (error) throw new Error(error.message)
}

const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const casuale = (n: number) => b64(crypto.getRandomValues(new Uint8Array(n)))

async function gettoni(corpo: Record<string, string>) {
  const r = await fetch(`${CIAM}/token-srv/token`, { method: 'POST', headers: { 'User-Agent': NAVIGATORE, 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, body: new URLSearchParams(corpo), signal: AbortSignal.timeout(20000) })
  const j = await r.json().catch(() => ({}))
  if (!r.ok || !j.access_token) throw new Error(`Accesso Cookidoo rifiutato (${r.status})`)
  return { accesso: j.access_token as string, rinnovo: (j.refresh_token ?? corpo.refresh_token) as string, scade: Date.now() + Number(j.expires_in ?? 43200) * 1000 }
}

// accesso con email e password, come fa l'app Cookidoo (OAuth con PKCE)
async function entra() {
  const email = Deno.env.get('COOKIDOO_EMAIL'), password = Deno.env.get('COOKIDOO_PASSWORD')
  if (!email || !password) throw new Error('Mancano email e password di Cookidoo')
  const scoperta = await (await fetch(`${CIAM}/.well-known/openid-configuration`, { signal: AbortSignal.timeout(20000) })).json()
  const prova = casuale(48), stato = casuale(12)
  const sfida = b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(prova))))
  // i cookie restano divisi per sito; la password va solo al server di accesso (CIAM)
  const barattoli = new Map<string, Map<string, string>>()
  async function passo(url: string, init: RequestInit = {}) {
    const u = new URL(url)
    if (u.protocol !== 'https:') throw new Error('Accesso su indirizzo non sicuro')
    const biscotti = barattoli.get(u.host) ?? new Map<string, string>()
    barattoli.set(u.host, biscotti)
    const r = await fetch(url, { ...init, redirect: 'manual', signal: AbortSignal.timeout(20000), headers: { 'User-Agent': NAVIGATORE, Cookie: [...biscotti].map(([k, v]) => `${k}=${v}`).join('; '), ...init.headers } })
    for (const c of r.headers.getSetCookie()) { const p = c.split(';')[0], i = p.indexOf('='); if (i > 0) biscotti.set(p.slice(0, i), p.slice(i + 1)) }
    return r
  }
  const inizio = new URL(scoperta.authorization_endpoint)
  inizio.search = String(new URLSearchParams({ response_type: 'code', client_id: 'mobile-android', redirect_uri: RITORNO, market: 'it', scope: 'openid profile email offline offline_access', state: stato, code_challenge: sfida, code_challenge_method: 'S256', ui_locales: 'it-IT' }))
  let url = inizio.toString(), pagina = ''
  for (let i = 0; i < 10 && !pagina; i++) {
    const r = await passo(url), verso = r.headers.get('location')
    if (r.status >= 300 && r.status < 400 && verso) { await r.body?.cancel(); url = new URL(verso, url).toString(); continue }
    if (r.status !== 200) throw new Error(`Pagina di accesso non raggiungibile (${r.status})`)
    pagina = await r.text()
  }
  const id = pagina.match(/name=["']requestId["'][^>]*value=["']([^"']+)["']/)?.[1] ?? pagina.match(/value=["']([0-9a-f-]{36})["'][^>]*name=["']requestId["']/)?.[1]
  if (!id) throw new Error('Pagina di accesso cambiata')
  let r = await passo(`${CIAM}/login-srv/login`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ requestId: id, username: email, password }) })
  url = `${CIAM}/login-srv/login`
  for (let i = 0; i < 10; i++) {
    const verso = r.headers.get('location')
    await r.body?.cancel()
    if (!(r.status >= 300 && r.status < 400) || !verso) break
    if (verso.startsWith(RITORNO)) {
      const q = new URLSearchParams(verso.split('?')[1])
      if (q.get('state') !== stato || !q.get('code')) break
      return await gettoni({ grant_type: 'authorization_code', code: q.get('code')!, redirect_uri: RITORNO, code_verifier: prova, client_id: 'mobile-android' })
    }
    url = new URL(verso, url).toString()
    if (new URL(url).origin !== CIAM) throw new Error(`Accesso deviato verso ${new URL(url).host}`)
    r = await passo(url)
  }
  throw new Error('Accesso non riuscito: controlla email e password di Cookidoo')
}

async function accesso(m: Memoria) {
  if (m.auth && Date.now() < m.auth.scade - 300000) return m.auth.accesso
  if (m.auth?.rinnovo) {
    try { m.auth = await gettoni({ grant_type: 'refresh_token', refresh_token: m.auth.rinnovo, client_id: 'mobile-android' }); return m.auth.accesso } catch { /* si rientra con la password */ }
  }
  m.auth = await entra()
  return m.auth.accesso
}

async function api(m: Memoria, metodo: string, url: string, corpo?: unknown, altre: Record<string, string> = {}) {
  const host = new URL(url).hostname
  if (!/(^|\.)(cookidoo\.it|tmmobile\.vorwerk-digital\.com|vorwerk-digital\.com|tmecosys\.com)$/.test(host)) throw new Error(`Indirizzo inatteso: ${host}`)
  const r = await fetch(url, { method: metodo, signal: AbortSignal.timeout(20000), headers: { Accept: 'application/json', Authorization: `Bearer ${await accesso(m)}`, ...(corpo !== undefined && { 'Content-Type': 'application/json' }), ...altre }, body: corpo === undefined ? undefined : JSON.stringify(corpo) })
  if (r.status === 401) m.auth = m.auth && { ...m.auth, scade: 0 }
  const t = await r.text()
  if (!r.ok) throw new Error(`Cookidoo ha risposto ${r.status}`)
  return t ? JSON.parse(t) : null
}

// dice a Cookidoo di mandare anche a noi le notifiche del Bimby
async function registra(m: Memoria) {
  const token = m.push.fcm.token
  if (m.registrato?.token === token && Date.now() - m.registrato.t < 6 * 3600000) return
  const HAL = { Accept: 'application/vnd.vorwerk.tmde2.rhd.mobile.hal+json, application/hal+json' }
  const casa = await api(m, 'GET', `${SITO}/.well-known/mobile-home`, undefined, HAL)
  const conf = casa?._links?.['tmde2:rmi-config']
  const c = await api(m, 'GET', conf?.href ?? conf, undefined, HAL)
  const link = c?._links?.['rmi:register-token']
  if (!link) throw new Error('Cookidoo non offre il controllo a distanza')
  m.telefono ??= crypto.randomUUID()
  await api(m, 'POST', link.href ?? link, { token, bundleId: 'com.vorwerk.cookidoo', platform: 'AN', mobileAppId: m.telefono }, { 'rmi-api-version': '2026-06-01' })
  m.registrato = { token, t: Date.now() }
}

// le credenziali da "telefono" per le notifiche di Google
async function credenziali(m: Memoria) {
  // il database riordina i campi e la libreria li confronta come testo: senza rimetterli in ordine
  // si registrerebbe da capo ogni minuto, finche' Google non rifiuta
  const c = m.push?.config
  if (c) m.push.config = { bundleId: c.bundleId, projectId: c.projectId, vapidKey: c.vapidKey }
  const r = new PushReceiver({ firebase: FIREBASE, credentials: m.push, debug: false })
  r.onCredentialsChanged(({ newCredentials }: Q) => { m.push = newCredentials })
  await r.registerIfNeeded()
}

const TAG = { login: 2, loginOk: 3, ping: 0, pong: 1, chiusura: 4, iq: 7, dati: 8 }

// resta in linea con Google per `durata` millisecondi e passa ogni notifica a `arriva`
async function ascolta(m: Memoria, durata: number, arriva: (d: unknown) => Promise<void>) {
  const gcm = m.push.gcm
  const linea = await Deno.connectTls({ hostname: 'mtalk.google.com', port: 5228 })
  const chiudi = setTimeout(() => { try { linea.close() } catch { /* gia' chiusa */ } }, durata)
  const manda = async (byte: Uint8Array) => { for (let n = 0; n < byte.length; ) n += await linea.write(byte.subarray(n)) }
  let entrato = false
  try {
    const login = mcs.LoginRequest.encodeDelimited({
      adaptiveHeartbeat: false, authService: 2, authToken: gcm.securityToken, id: 'chrome-94.0.4606.51', domain: 'mcs.android.com',
      deviceId: `android-${BigInt(gcm.androidId).toString(16)}`, networkType: 1, resource: gcm.androidId, user: gcm.androidId, useRmq2: true,
      setting: [{ name: 'new_vc', value: '1' }], clientEvent: [], receivedPersistentId: m.visti ?? [],
    }).finish()
    await manda(Buffer.concat([Buffer.from([41, TAG.login]), login]))
    let resto = Buffer.alloc(0), versione = false
    const pezzo = new Uint8Array(16384)
    while (true) {
      const n = await linea.read(pezzo)
      if (n === null) break
      resto = Buffer.concat([resto, pezzo.subarray(0, n)])
      if (!versione) { resto = resto.subarray(1); versione = true }
      while (resto.length >= 2) {
        // un messaggio e': tipo, lunghezza (varint), contenuto
        let lung = 0, i = 1, sposta = 0, finita = false
        while (i < resto.length) { const b = resto[i++]; lung += (b & 127) * 2 ** sposta; sposta += 7; if (!(b & 128)) { finita = true; break } }
        if (!finita || resto.length < i + lung) break
        const tipo = resto[0], corpo = resto.subarray(i, i + lung)
        resto = resto.subarray(i + lung)
        if (tipo === TAG.loginOk) { entrato = true; m.visti = [] }
        else if (tipo === TAG.ping) await manda(Buffer.concat([Buffer.from([TAG.pong]), mcs.HeartbeatAck.encodeDelimited({}).finish()]))
        else if (tipo === TAG.chiusura) return entrato
        else if (tipo === TAG.dati) {
          const msg = mcs.DataMessageStanza.toObject(mcs.DataMessageStanza.decode(corpo), { longs: String, bytes: Buffer })
          if (msg.persistentId) m.visti = [...(m.visti ?? []), msg.persistentId].slice(-30)
          let dati: unknown
          try {
            const chiaro = msg.rawData?.length && msg.appData?.some((a: Q) => a.key === 'crypto-key') ? decifra(msg, m.push.keys) : null
            dati = chiaro ? (chiaro.data ?? chiaro) : Object.fromEntries((msg.appData ?? []).map((a: Q) => [a.key, a.value]))
          } catch (e) { console.log('notifica non leggibile', String(e)); continue }
          await arriva(dati)
        }
      }
    }
  } catch (e) {
    if (!(e instanceof Deno.errors.BadResource || e instanceof Deno.errors.Interrupted)) throw e
  } finally {
    clearTimeout(chiudi)
    try { linea.close() } catch { /* gia' chiusa */ }
  }
  return entrato
}

async function giro() {
  const { memoria: m, stato: s } = await leggi()
  const ora = Date.now()
  // uno solo alla volta, e dopo un accesso fallito si aspetta per non far bloccare l'account
  if (ora - (s.ascolto ?? 0) < 45000 || ora < (m.dopo ?? 0)) return
  s.ascolto = ora
  await scrivi({ stato: s })
  try {
    await credenziali(m)
    await registra(m)
    await scrivi({ memoria: m })
    s.collegato = true; s.errore = null
    await scrivi({ stato: s })
    const entrato = await ascolta(m, 58000, async (dati) => {
      const c = contenuto(dati)
      if (c) { s.cottura = cottura(c, Date.now()); s.ricevute = (s.ricevute ?? 0) + 1 }
      else { s.ignorate = (s.ignorate ?? 0) + 1; console.log('notifica senza cottura', Object.keys((dati as Q) ?? {}).join(',')) }
      await scrivi({ stato: s })
    })
    if (!entrato) throw new Error('Google non ha accettato il collegamento')
  } catch (e) {
    const testo = e instanceof Error ? e.message : String(e)
    console.error('bimby', testo)
    s.collegato = false; s.errore = testo
    if (/Accesso|password|Pagina|regist/.test(testo)) m.dopo = Date.now() + 30 * 60000
    await scrivi({ stato: s })
  }
  await scrivi({ memoria: m })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: testate })
  try {
    if (req.method !== 'POST') return rispondi({ errore: 'Metodo non ammesso' }, 405)
    const q = await req.json().catch(() => ({}))
    // chiamato dall'orologio del server ogni minuto: non restituisce nulla
    if (q.azione === 'giro') { (globalThis as Q).EdgeRuntime.waitUntil(giro().catch((e) => console.error(String(e)))); return rispondi({ ok: true }) }

    const { data: chi } = await db.auth.getUser((req.headers.get('Authorization') ?? '').replace(/^Bearer /, ''))
    if (!chi?.user) return rispondi({ errore: 'Accesso richiesto' }, 401)
    const { data: membro } = await db.from('membri').select('user_id').eq('user_id', chi.user.id).maybeSingle()
    if (!membro) return rispondi({ errore: 'Non sei tra le persone di casa' }, 403)
    if (q.azione === 'stato') { const { stato } = await leggi(); return rispondi({ cottura: stato.cottura ?? null, collegato: !!stato.collegato, errore: stato.errore ?? null }) }
    return rispondi({ errore: 'Richiesta non valida' }, 400)
  } catch (err) {
    console.error(String(err))
    return rispondi({ errore: (err as Error).message }, 502)
  }
})
