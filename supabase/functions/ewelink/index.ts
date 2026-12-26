import { createClient } from 'npm:@supabase/supabase-js@2.58.0'
import { caso, ewelink, sirenaValida, TAPPARELLE, type Chiavi } from './ewelink.ts'

const APP = 'https://attrezzatidario-web.github.io'
const PAGINA = APP + '/domotica-casa/'
const url = Deno.env.get('SUPABASE_URL')!
const db = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
const appid = (Deno.env.get('EWELINK_APPID') ?? '').trim(), segreto = (Deno.env.get('EWELINK_SEGRETO') ?? '').trim()
const e = ewelink({ appid, segreto, ritorno: url + '/functions/v1/ewelink' })

const testate = { 'Access-Control-Allow-Origin': APP, 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS', Vary: 'Origin' }
const rispondi = (dati: unknown, status = 200) => Response.json(dati, { status, headers: testate })
const torna = (esito: string) => new Response(null, { status: 302, headers: { Location: `${PAGINA}?ewelink=${esito}` } })

async function chiavi(): Promise<Chiavi> {
  const { data: k } = await db.from('ewelink').select('regione,at,at_scade,rt').eq('id', 1).single()
  if (!k?.at) throw Object.assign(new Error('eWeLink non ancora collegato'), { http: 409 })
  if (Date.parse(k.at_scade) - Date.now() > 3 * 864e5) return k as Chiavi
  const nuove = await e.rinnova(k as Chiavi)
  await db.from('ewelink').update(nuove).eq('id', 1)
  return nuove
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: testate })

  // ritorno dalla pagina di accesso eWeLink: vale solo con lo stato creato da chi e' di casa, una volta sola
  if (req.method === 'GET') {
    const q = new URL(req.url).searchParams, code = q.get('code'), stato = q.get('state'), regione = q.get('region')
    if (!code || !stato || !regione) return torna('errore')
    const { data } = await db.from('ewelink').update({ stato: null, stato_scade: null }).eq('id', 1).eq('stato', stato).gt('stato_scade', new Date().toISOString()).select('id')
    if (!data?.length) return torna('scaduto')
    try {
      await db.from('ewelink').update(await e.primaChiave(code, regione)).eq('id', 1)
      return torna('ok')
    } catch (err) { console.error(String(err)); return torna('errore') }
  }
  if (req.method !== 'POST') return rispondi({ errore: 'Metodo non ammesso' }, 405)

  // il motore delle scene chiama con la chiave di servizio, che conoscono solo le funzioni
  if (req.headers.get('x-interno') !== Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')) {
    const { data: chi } = await db.auth.getUser((req.headers.get('Authorization') ?? '').replace(/^Bearer /, ''))
    if (!chi?.user) return rispondi({ errore: 'Accesso richiesto' }, 401)
    const { data: membro } = await db.from('membri').select('user_id').eq('user_id', chi.user.id).maybeSingle()
    if (!membro) return rispondi({ errore: 'Non sei tra le persone di casa' }, 403)
  }

  try {
    const r = await req.json().catch(() => ({}))
    if (!appid || !segreto) return rispondi({ errore: 'Manca la chiave sviluppatore eWeLink' }, 503)
    if (r.azione === 'collega') {
      // solo la forma delle chiavi, mai il contenuto
      console.log('forma chiavi', JSON.stringify({ appid: appid.length, segreto: segreto.length, uguali: appid === segreto, pulito: /^[A-Za-z0-9]+$/.test(segreto), spazi: segreto !== Deno.env.get('EWELINK_SEGRETO') }))
      const stato = caso(32)
      await db.from('ewelink').update({ stato, stato_scade: new Date(Date.now() + 6e5).toISOString() }).eq('id', 1)
      return rispondi({ url: await e.paginaAccesso(stato) })
    }
    if (r.azione === 'dispositivi') {
      const dispositivi = await e.dispositivi(await chiavi())
      if (r.cerca) console.log('trovati', JSON.stringify(dispositivi.map((d: any) => [d.uiid, d.modello, d.online, d.canali.map((c: any) => Object.keys(c).at(-1))]))) // solo tipi, niente nomi
      return rispondi({ dispositivi })
    }
    if (r.azione === 'sirena' && typeof r.id === 'string' && sirenaValida(r.impostazioni)) {
      await e.sirena(await chiavi(), r.id, r.impostazioni)
      return rispondi({ ok: true })
    }
    // prova a mano: unico caso in cui la sirena suona; con suona false si prova a fermarla
    if (r.azione === 'prova' && typeof r.id === 'string' && typeof r.suona === 'boolean' && sirenaValida(r.impostazioni)) {
      await e.sirena(await chiavi(), r.id, r.impostazioni, r.suona)
      return rispondi({ ok: true })
    }
    const tapparella = typeof r.canale === 'string' && Object.hasOwn(TAPPARELLE, r.canale)
    if (r.azione === 'comando' && typeof r.id === 'string' && tapparella && (r.pos === 'ferma' || (Number.isInteger(r.pos) && r.pos >= 0 && r.pos <= 100))) {
      await e.comando(await chiavi(), r.id, r.canale, { pos: r.pos })
      return rispondi({ ok: true })
    }
    if (r.azione === 'comando' && typeof r.id === 'string' && typeof r.on === 'boolean' && (r.canale === null || Number.isInteger(r.canale))) {
      await e.comando(await chiavi(), r.id, r.canale, { on: r.on })
      return rispondi({ ok: true })
    }
    return rispondi({ errore: 'Richiesta non valida' }, 400)
  } catch (err: any) {
    console.error(String(err))
    return rispondi({ errore: err.message }, err.http ?? 502)
  }
})
