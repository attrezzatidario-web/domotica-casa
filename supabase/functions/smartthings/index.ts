import { createClient } from 'npm:@supabase/supabase-js@2.58.0'
import webpush from 'npm:web-push@3.6.7'
import { avvisi, daLeggere } from './lavatrice.js'
import { comando, smartthings } from './smartthings.ts'

const APP = 'https://attrezzatidario-web.github.io'
const url = Deno.env.get('SUPABASE_URL')!
const db = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
const id = (Deno.env.get('SMARTTHINGS_ID') ?? '').trim(), segreto = (Deno.env.get('SMARTTHINGS_SEGRETO') ?? '').trim()
const st = smartthings({ id, segreto, ritorno: url + '/functions/v1/smartthings' })

const testate = { 'Access-Control-Allow-Origin': APP, 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS', Vary: 'Origin' }
const rispondi = (dati: unknown, status = 200) => Response.json(dati, { status, headers: testate })
const torna = (esito: string) => new Response(null, { status: 302, headers: { Location: `${APP}/domotica-casa/?smartthings=${esito}` } })
const adesso = (ms = 0) => new Date(Date.now() + ms).toISOString()

// la chiave dura un giorno e quella di rinnovo vale una volta sola: rinnova uno alla volta
async function chiave(): Promise<string> {
  for (let giro = 0; giro < 12; giro++) {
    const { data: k } = await db.from('smartthings').select('at,at_scade,rt').eq('id', 1).single()
    if (!k?.at) throw Object.assign(new Error('SmartThings non ancora collegato'), { http: 409 })
    if (Date.parse(k.at_scade) - Date.now() > 36e5) return k.at
    const { data: mio } = await db.from('smartthings').update({ rinnovo: adesso() }).eq('id', 1).eq('rt', k.rt).or(`rinnovo.is.null,rinnovo.lt.${adesso(-30000)}`).select('id')
    if (mio?.length) {
      const nuove = await st.rinnova(k.rt)
      const { error } = await db.from('smartthings').update({ ...nuove, rinnovo: null }).eq('id', 1)
      if (error) throw new Error('Chiave SmartThings non salvata')
      return nuove.at
    }
    await new Promise((r) => setTimeout(r, 700))
  }
  throw new Error('SmartThings non risponde')
}

async function avvisa(titolo: string, testo: string) {
  const { data: k } = await db.from('segreti').select('dati').eq('id', 1).single(), { data } = await db.from('telefoni').select('endpoint, dati')
  if (!k?.dati?.publicKey) return
  webpush.setVapidDetails(APP + '/domotica-casa/', k.dati.publicKey, k.dati.privateKey)
  await Promise.allSettled((data ?? []).map((t) => webpush.sendNotification(t.dati, JSON.stringify({ titolo, testo }), { TTL: 3600, urgency: 'high' })))
}

// la stessa cosa detta dall'Echo, se nell'app e' stato chiesto
const dillo = (tipo: string, testo: string) => fetch(`${url}/functions/v1/voce`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-interno': Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')! }, body: JSON.stringify({ tipo, testo }), signal: AbortSignal.timeout(20000) }).catch((e) => console.error('voce', String(e)))

// legge la lavatrice, la salva e avvisa se e' cambiato qualcosa. Chi arriva secondo non legge e non avvisa.
async function lavatrice(serve: (s: any, letta: number) => boolean) {
  const { data: p } = await db.from('smartthings').select('at,lavatrice,lavatrice_letta').eq('id', 1).single()
  if (!p?.at || !serve(p.lavatrice?.stato, p.lavatrice_letta ? Date.parse(p.lavatrice_letta) : 0)) return p?.lavatrice ?? null
  const mia = db.from('smartthings').update({ lavatrice_letta: adesso() }).eq('id', 1)
  const { data: preso } = await (p.lavatrice_letta ? mia.eq('lavatrice_letta', p.lavatrice_letta) : mia.is('lavatrice_letta', null)).select('id')
  if (!preso?.length) return p.lavatrice
  const at = await chiave(), id = p.lavatrice?.id ?? await st.cercaLavatrice(at)
  if (!id) return null
  const nuova = { id, stato: await st.lavatrice(at, id) }
  await db.from('smartthings').update({ lavatrice: nuova }).eq('id', 1)
  for (const [titolo, testo] of avvisi(p.lavatrice?.stato, nuova.stato, Date.now())) {
    await avvisa(titolo, testo)
    await dillo(titolo === 'Lavasciuga' ? 'bucato' : 'detersivo', titolo === 'Lavasciuga' ? testo : `${titolo}: ${testo}`)
  }
  return nuova
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: testate })
  // ritorno dalla pagina di accesso: vale solo con lo stato creato da chi e' di casa, una volta sola
  if (req.method === 'GET') {
    const q = new URL(req.url).searchParams, code = q.get('code'), stato = q.get('state')
    if (!code || !stato) return torna('errore')
    const { data } = await db.from('smartthings').update({ stato: null, stato_scade: null }).eq('id', 1).eq('stato', stato).gt('stato_scade', adesso()).select('id')
    if (!data?.length) {
      // certi browser aprono due volte la pagina di ritorno: se il collegamento e' riuscito va bene cosi'
      await new Promise((r) => setTimeout(r, 2500))
      const { data: k } = await db.from('smartthings').select('id').eq('id', 1).gt('at_scade', adesso()).maybeSingle()
      return torna(k ? 'ok' : 'scaduto')
    }
    try {
      const { error } = await db.from('smartthings').update({ ...await st.primaChiave(code), rinnovo: null, vista: null, letto: null }).eq('id', 1)
      if (error) throw new Error('chiave non salvata')
      return torna('ok')
    } catch (err: any) { console.error(String(err), err.codice ?? ''); return torna('errore') }
  }
  if (req.method !== 'POST') return rispondi({ errore: 'Metodo non ammesso' }, 405)

  const r = await req.json().catch(() => ({}))
  // il giro di ogni minuto: legge solo se e' passato abbastanza tempo, quindi chiamarlo da fuori non cambia nulla
  if (r.azione === 'giro') {
    await lavatrice((s, letta) => daLeggere(s, letta, Date.now())).catch((e) => console.error('lavatrice', String(e), e.codice ?? ''))
    return rispondi({ ok: true })
  }

  // le altre nostre funzioni (Alexa) chiamano con la chiave di servizio
  if (req.headers.get('x-interno') !== Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')) {
    const { data: chi } = await db.auth.getUser((req.headers.get('Authorization') ?? '').replace(/^Bearer /, ''))
    if (!chi?.user) return rispondi({ errore: 'Accesso richiesto' }, 401)
    const { data: membro } = await db.from('membri').select('user_id').eq('user_id', chi.user.id).maybeSingle()
    if (!membro) return rispondi({ errore: 'Non sei tra le persone di casa' }, 403)
  }

  try {
    if (!id || !segreto) return rispondi({ errore: 'Mancano le chiavi SmartThings' }, 503)
    if (r.azione === 'collega') {
      const stato = [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, '0')).join('')
      await db.from('smartthings').update({ stato, stato_scade: adesso(6e5) }).eq('id', 1)
      return rispondi({ url: st.paginaAccesso(stato) })
    }
    if (r.azione === 'dispositivi') {
      // il piano ha un tetto di chiamate al mese: una lettura vale 20 secondi per tutti
      const { data: v } = await db.from('smartthings').select('vista,letto').eq('id', 1).single()
      if (!r.cerca && v?.vista && Date.now() - Date.parse(v.letto) < 20000) return rispondi({ dispositivi: v.vista })
      const dispositivi = await st.dispositivi(await chiave())
      if (r.cerca) console.log('trovati', JSON.stringify(dispositivi.map((d: any) => [d.tipo, d.online, d.capacita]))) // solo tipi, niente nomi
      const vista = dispositivi.map(({ capacita: _, ...d }: any) => d)
      await db.from('smartthings').update({ vista, letto: adesso() }).eq('id', 1)
      return rispondi({ dispositivi: vista })
    }
    if (r.azione === 'lavatrice') return rispondi({ lavatrice: await lavatrice((_, letta) => Date.now() - letta > (r.subito ? 2000 : 20000)) })
    const c = r.azione === 'comando' && typeof r.id === 'string' ? comando(r.comando) : null
    if (!c) return rispondi({ errore: 'Richiesta non valida' }, 400)
    await st.comanda(await chiave(), r.id, c)
    await db.from('smartthings').update({ letto: adesso(-6e5) }).eq('id', 1)
    return rispondi({ ok: true })
  } catch (err: any) {
    console.error(String(err), err.codice ?? '')
    return rispondi({ errore: err.message }, err.http ?? 502)
  }
})
