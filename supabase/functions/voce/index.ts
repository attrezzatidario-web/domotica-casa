// Avvisi a voce: le altre nostre funzioni chiedono, qui si decide se e' il caso e si lascia il messaggio all'Echo.
import { createClient } from 'npm:@supabase/supabase-js@2.58.0'
import { chiamaEcho } from '../alexa/echo.js'
import { siDice } from './regole.js'

const servizio = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const db = createClient(Deno.env.get('SUPABASE_URL')!, servizio, { auth: { persistSession: false } })
// deno-lint-ignore no-explicit-any
const dopo = (p: Promise<unknown>) => (globalThis as any).EdgeRuntime?.waitUntil(p.catch((e) => console.error(String(e))))

Deno.serve(async (req) => {
  if (req.method !== 'POST' || req.headers.get('x-interno') !== servizio) return Response.json({ errore: 'Accesso richiesto' }, { status: 401 })
  const { tipo, testo } = await req.json().catch(() => ({}))
  if (typeof testo !== 'string' || !testo.trim()) return Response.json({ errore: 'Messaggio vuoto' }, { status: 400 })
  const [scene, motore] = await Promise.all([db.from('scene').select('dati').eq('id', 1).single(), db.from('motore').select('dati').eq('id', 1).single()])
  const voce = scene.data?.dati?.voce, ora = Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Rome' }).format(Date.now()))
  const esito = siDice({ voce, tipo, fase: motore.data?.dati?.allarme?.fase ?? 'spento', ora })
  console.log('voce', tipo, esito)
  if (esito !== 'si') return Response.json({ esito })
  const livello = ['basso', 'medio', 'alto'].includes(voce.livello) ? voce.livello : 'medio', id = crypto.randomUUID()
  const { error } = await db.from('messaggi').insert({ id, di: null, livello, testo: testo.trim().slice(0, 300), file: null })
  if (error) { console.error('voce', error.message); return Response.json({ errore: 'Messaggio non salvato' }, { status: 502 }) }
  try { await chiamaEcho(db, livello, dopo) } catch (e) {
    console.error('voce', String(e))
    await db.from('messaggi').update({ errore: String(e).slice(0, 100) }).eq('id', id)
    return Response.json({ errore: 'Echo non raggiunto' }, { status: 502 })
  }
  return Response.json({ esito })
})
