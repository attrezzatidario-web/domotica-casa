// Ponte fra l'app di casa e il programmino installato sulla TV.
// La TV chiama con una chiave sua (qui c'è solo l'impronta), l'app con l'accesso di casa.
import { createClient } from 'npm:@supabase/supabase-js@2.58.0'
import { comando, inLinea, statoTv } from './comandi.js'

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
const testate = { 'Access-Control-Allow-Origin': 'https://attrezzatidario-web.github.io', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS', Vary: 'Origin' }
const rispondi = (dati: unknown, status = 200) => Response.json(dati, { status, headers: testate })
const dorme = (ms: number) => new Promise((r) => setTimeout(r, ms))
const impronta = async (s: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('')

async function dallaTv(chiave: string, q: { stato?: unknown; subito?: boolean }) {
  const { data: tv } = await db.from('tv').select('id').eq('impronta', await impronta(chiave)).maybeSingle()
  if (!tv) return rispondi({ errore: 'Chiave non valida' }, 401)
  await db.from('tv').update({ stato: statoTv(q.stato), visto: new Date().toISOString() }).eq('id', tv.id)
  // si aspetta un comando fino a 20 secondi: così arriva subito senza chiamate continue
  const fine = Date.now() + (q.subito ? 0 : 20000)
  do {
    // chi è vecchio di un minuto non si esegue più
    await db.from('tv_comandi').delete().lt('creato', new Date(Date.now() - 60000).toISOString())
    const { data } = await db.from('tv_comandi').delete().gt('id', 0).select('id, comando')
    if (data?.length) return rispondi({ comandi: data.sort((a, b) => a.id - b.id).map((x) => x.comando) })
    if (Date.now() < fine) await dorme(600)
  } while (Date.now() < fine)
  return rispondi({ comandi: [] })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: testate })
  try {
    if (req.method !== 'POST') return rispondi({ errore: 'Metodo non ammesso' }, 405)
    const q = await req.json().catch(() => ({}))
    const chiave = req.headers.get('x-tv')
    if (chiave) return await dallaTv(chiave, q)

    const { data: chi } = await db.auth.getUser((req.headers.get('Authorization') ?? '').replace(/^Bearer /, ''))
    if (!chi?.user) return rispondi({ errore: 'Accesso richiesto' }, 401)
    const { data: membro } = await db.from('membri').select('user_id').eq('user_id', chi.user.id).maybeSingle()
    if (!membro) return rispondi({ errore: 'Non sei tra le persone di casa' }, 403)

    const { data: tv } = await db.from('tv').select('stato, visto').eq('id', 1).maybeSingle()
    if (q.azione === 'leggi') return rispondi({ inLinea: inLinea(tv?.visto), ...(tv?.stato ?? {}) })
    const c = q.azione === 'comando' ? comando(q.comando) : null
    if (!c) return rispondi({ errore: 'Richiesta non valida' }, 400)
    if (!inLinea(tv?.visto)) return rispondi({ errore: 'La TV è spenta o il programma non è avviato' }, 409)
    const { error } = await db.from('tv_comandi').insert({ comando: c })
    if (error) throw new Error('Comando non inviato')
    return rispondi({ ok: true })
  } catch (err) {
    console.error(String(err))
    return rispondi({ errore: 'Errore del server' }, 502)
  }
})
