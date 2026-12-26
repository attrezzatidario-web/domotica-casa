import { createClient } from 'npm:@supabase/supabase-js@2.58.0'
import { tuya } from './tuya.ts'

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
const id = (Deno.env.get('TUYA_ID') ?? '').trim(), segreto = (Deno.env.get('TUYA_SEGRETO') ?? '').trim()
const t = tuya({ id, segreto })

const testate = { 'Access-Control-Allow-Origin': 'https://attrezzatidario-web.github.io', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS', Vary: 'Origin' }
const rispondi = (dati: unknown, status = 200) => Response.json(dati, { status, headers: testate })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: testate })
  if (req.method !== 'POST') return rispondi({ errore: 'Metodo non ammesso' }, 405)

  // il motore delle scene chiama con la chiave di servizio, che conoscono solo le funzioni
  if (req.headers.get('x-interno') !== Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')) {
    const { data: chi } = await db.auth.getUser((req.headers.get('Authorization') ?? '').replace(/^Bearer /, ''))
    if (!chi?.user) return rispondi({ errore: 'Accesso richiesto' }, 401)
    const { data: membro } = await db.from('membri').select('user_id').eq('user_id', chi.user.id).maybeSingle()
    if (!membro) return rispondi({ errore: 'Non sei tra le persone di casa' }, 403)
  }

  try {
    if (!id || !segreto) return rispondi({ errore: 'Mancano le chiavi Tuya' }, 503)
    const r = await req.json().catch(() => ({}))
    if (r.azione === 'dispositivi') return rispondi({ dispositivi: await t.dispositivi() })
    const lumValida = r.lum === undefined || (Number.isFinite(r.lum) && r.lum >= 1 && r.lum <= 100)
    if (r.azione === 'comando' && /^[\w-]{5,64}$/.test(r.id) && /^switch(_led|_\d)?$/.test(r.canale) && (r.on === undefined || typeof r.on === 'boolean') && lumValida) {
      await t.comando(r.id, r.canale, { on: r.on, lum: r.lum })
      return rispondi({ ok: true })
    }
    return rispondi({ errore: 'Richiesta non valida' }, 400)
  } catch (err: any) {
    console.error(String(err))
    return rispondi({ errore: err.message }, 502)
  }
})
