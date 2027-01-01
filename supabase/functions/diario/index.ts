// Ogni due minuti: cosa e' cambiato in casa, e chi non risponde piu'. Legge e scrive il diario, non comanda nulla.
import { createClient } from 'npm:@supabase/supabase-js@2.58.0'
import webpush from 'npm:web-push@3.6.7'
import { dalMotore, differenze, guardia, letture, nuovi, parola } from './regole.js'

const url = Deno.env.get('SUPABASE_URL')!, servizio = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const db = createClient(url, servizio, { auth: { persistSession: false } })
const APP = 'https://attrezzatidario-web.github.io'
// deno-lint-ignore no-explicit-any
type Q = any

const leggi = async (funzione: string): Promise<Q[] | null> => {
  try {
    const r = await fetch(`${url}/functions/v1/${funzione}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-interno': servizio }, body: '{"azione":"dispositivi"}', signal: AbortSignal.timeout(30000) })
    return r.ok ? (await r.json()).dispositivi : null
  } catch { return null }
}
async function avvisa(titolo: string, testo: string) {
  const k = (await db.from('segreti').select('dati').eq('id', 1).single()).data?.dati
  if (!k?.publicKey) return
  webpush.setVapidDetails(APP + '/domotica-casa/', k.publicKey, k.privateKey)
  const { data } = await db.from('telefoni').select('dati')
  await Promise.allSettled((data ?? []).map((t: Q) => webpush.sendNotification(t.dati, JSON.stringify({ titolo, testo }), { TTL: 3600 })))
}

async function giro() {
  const adesso = Date.now()
  // uno alla volta, e mai due volte nello stesso minuto
  const { data: preso } = await db.from('sguardo').update({ letto: new Date(adesso).toISOString() }).eq('id', 1).lt('letto', new Date(adesso - 90000).toISOString()).select('dati')
  if (!preso?.length) return
  const s: Q = preso[0].dati ?? {}
  const conTuya = !s.tuya || adesso - s.tuya > 9.5 * 60000 // SmartLife ha un tetto di letture: ogni dieci minuti
  const [casa, motore, scene, tv, st, ewelink, tuya] = await Promise.all([
    db.from('casa').select('dati').eq('id', 1).single(), db.from('motore').select('dati').eq('id', 1).single(), db.from('scene').select('dati').eq('id', 1).single(),
    db.from('tv').select('stato,visto').eq('id', 1).maybeSingle(), db.from('smartthings').select('lavatrice').eq('id', 1).maybeSingle(), leggi('ewelink'), conTuya ? leggi('tuya') : null,
  ])
  const dispositivi: Q[] = casa.data?.dati?.dispositivi ?? [], m: Q = motore.data?.dati ?? {}, r: Q = scene.data?.dati ?? {}
  if (!dispositivi.length) return
  const l: Q = letture(dispositivi, { ewelink, tuya })
  const stati: Record<string, string> = { ...s.stati }
  for (const [id, v] of Object.entries(l) as Q[]) if (v.stato) stati[id] = v.stato
  for (const x of dispositivi) {
    if (x.tipo === 'tv') stati[x.id] = parola(x, { on: !!tv.data?.visto && adesso - Date.parse(tv.data.visto) < 90000 && !!tv.data.stato?.accesa })!
    if (x.tipo === 'lavatrice') { const p = parola(x, st.data?.lavatrice?.stato ?? {}); if (p) stati[x.id] = p }
  }
  const visti: Q = m.visti ?? {}, primo = !s.stati
  let eventi: Q[] = primo ? [] : [...dalMotore(m.diario ?? [], s.motore ?? adesso), ...differenze(s.stati, stati, dispositivi, { scattati: visti, visti: s.visti ?? visti, adesso })]

  // se tace tutta eWeLink manca internet o la corrente: lo dice gia' il motore
  const muta = (ewelink ?? []).length > 1 && ewelink!.every((d) => d.online === false)
  const ora = Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Rome' }).format(adesso))
  const inserito = (m.allarme?.fase ?? 'spento') !== 'spento'
  const g = muta ? { stato: s.guardia ?? {}, avvisi: [], eventi: [] } : guardia(s.guardia ?? {}, l, dispositivi, { adesso, zitti: r.zitti ?? [], subito: inserito ? [...(r.allarme?.sensori ?? []), ...(r.allarme?.sirene ?? [])] : [], giorno: ora >= 8 && ora < 22 })
  eventi = [...eventi, ...g.eventi].sort((a, b) => a.t - b.t)

  if (eventi.length) {
    const { data: recenti } = await db.from('eventi').select('t,tipo,nome,testo').gt('t', new Date(adesso - 20 * 60000).toISOString()).order('t')
    const veri = nuovi(eventi, (recenti ?? []).map((e: Q) => ({ ...e, t: Date.parse(e.t) })))
    if (veri.length) {
      const { error } = await db.from('eventi').insert(veri.map((e: Q) => ({ t: new Date(e.t).toISOString(), tipo: e.tipo, nome: e.nome, testo: e.testo, dispositivo: e.dispositivo ?? null })))
      if (error) throw new Error(error.message)
    }
  }
  const ultima = Math.max(s.motore ?? (primo ? adesso : 0), ...(m.diario ?? []).map((d: Q) => d.t))
  await db.from('sguardo').update({ dati: { stati, visti, guardia: g.stato, motore: ultima, tuya: tuya ? adesso : s.tuya ?? null } }).eq('id', 1)
  for (const [titolo, testo] of g.avvisi) await avvisa(titolo, testo)
  if (ora === 4) await db.from('eventi').delete().lt('t', new Date(adesso - 60 * 864e5).toISOString())
  console.log('diario', eventi.length, Object.keys(l).length, Object.keys(g.stato).length)
}

// Lo chiama solo l'orologio del server: non restituisce nulla e non fa nulla se ha appena girato.
Deno.serve((req) => {
  if (req.method !== 'POST') return new Response(null, { status: 405 })
  // deno-lint-ignore no-explicit-any
  ;(globalThis as any).EdgeRuntime.waitUntil(giro().catch((e) => console.error('diario', String(e))))
  return Response.json({ ok: true })
})
