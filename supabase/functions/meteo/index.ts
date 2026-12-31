// Ogni 15 minuti: legge sensori e previsioni, li salva per i grafici e avvisa se serve. Gira anche con l'app chiusa.
import { createClient } from 'npm:@supabase/supabase-js@2.58.0'
import webpush from 'npm:web-push@3.6.7'
import { consigli, daAvvisare, eFuori, previsioni, urlPrevisioni } from '../scene/meteo.js'
import { BASE, COLORI, leggiZona, nomeUltimo, perGiorni } from '../scene/allerta.js'

const url = Deno.env.get('SUPABASE_URL')!, servizio = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const db = createClient(url, servizio, { auth: { persistSession: false } })
const APP = 'https://attrezzatidario-web.github.io'
// deno-lint-ignore no-explicit-any
type Q = any

async function avvisa(titolo: string, testo: string) {
  const k = (await db.from('segreti').select('dati').eq('id', 1).single()).data?.dati
  if (!k?.publicKey) return
  webpush.setVapidDetails(APP + '/domotica-casa/', k.publicKey, k.privateKey)
  const { data } = await db.from('telefoni').select('dati')
  await Promise.allSettled((data ?? []).map((t: Q) => webpush.sendNotification(t.dati, JSON.stringify({ titolo, testo }), { TTL: 3600 })))
}

// la stessa cosa detta dall'Echo, se nell'app e' stato chiesto
const dillo = (tipo: string, testo: string) => fetch(`${url}/functions/v1/voce`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-interno': servizio }, body: JSON.stringify({ tipo, testo }), signal: AbortSignal.timeout(20000) }).catch((e) => console.error('voce', String(e)))

// Open-Meteo ogni tanto rifiuta (troppe richieste allo stesso minuto): si dice il perche' e si riprova
async function scarica(luogo: Q, adesso: number) {
  for (const attesa of [0, 15000, 40000]) {
    await new Promise((r) => setTimeout(r, attesa))
    try {
      const r = await fetch(urlPrevisioni(luogo), { signal: AbortSignal.timeout(20000) }), j = await r.json().catch(() => null)
      const prev = previsioni(j, adesso)
      if (prev) return prev
      console.error('previsioni', r.status, String(j?.reason ?? 'risposta vuota').slice(0, 160))
    } catch (e) { console.error('previsioni', String(e)) }
  }
  throw new Error('previsioni non leggibili dopo 3 tentativi')
}

// il bollettino (5 MB) si scarica solo quando ne esce uno nuovo
async function allerta(luogo: Q, vecchia: Q) {
  try {
    const punto = `${luogo.lat},${luogo.lon}`
    const coda = await (await fetch(BASE + 'all/latest_all.zip', { headers: { Range: 'bytes=-4000' }, signal: AbortSignal.timeout(20000) })).text()
    const nome = nomeUltimo(coda)
    if (!nome || (vecchia?.bollettino === nome && vecchia.punto === punto)) return vecchia ?? null
    const zona = async (g: string) => {
      const r = await fetch(`${BASE}geojson/${nome}_${g}.json`, { signal: AbortSignal.timeout(30000) })
      if (!r.ok) throw new Error(`bollettino ${r.status}`)
      return leggiZona(await r.json(), luogo)
    }
    return { bollettino: nome, punto, oggi: await zona('today'), domani: await zona('tomorrow') }
  } catch (e) {
    console.error('allerta', String(e))
    return vecchia ?? null
  }
}

async function giro() {
  const dati = (await db.from('casa').select('dati').eq('id', 1).single()).data?.dati
  if (!dati?.meteo) return
  const { data: ultima } = await db.from('letture').select('t, dati').order('t', { ascending: false }).limit(1).maybeSingle()
  if (ultima && Date.now() - Date.parse(ultima.t) < 14 * 60000) return
  const adesso = Date.now()
  const prev = await scarica(dati.meteo, adesso)

  const usati = dati.dispositivi.filter((x: Q) => x.ewelink && ['termometro', 'sensore'].includes(x.tipo))
  let letti: Q[] = []
  if (usati.length) {
    const r = await fetch(`${url}/functions/v1/ewelink`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-interno': servizio }, body: '{"azione":"dispositivi"}', signal: AbortSignal.timeout(30000) })
    if (r.ok) letti = (await r.json()).dispositivi
  }
  const canale = (x: Q) => { const v = letti.find((d) => d.id === x.ewelink.id); return v && v.online !== false ? v.canali.find((c: Q) => c.canale === x.ewelink.canale) : null }
  const sensori: Record<string, { temp: number; um: number }> = {}, stanze: Q[] = [], aperte: string[] = []
  let fuori: { temp: number; um: number } | null = null
  for (const x of usati) {
    const k = canale(x)
    if (x.tipo === 'sensore') { if (k?.aperto === true) aperte.push(x.nome); continue }
    if (typeof k?.aria?.temp !== 'number') continue
    sensori[x.id] = k.aria
    if (eFuori(x)) fuori = k.aria
    else stanze.push({ id: x.id, nome: x.nome, ...k.aria })
  }

  const mandati: Record<string, number> = { ...ultima?.dati?.mandati }
  const oraLocale = Number(new Intl.DateTimeFormat('it-IT', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Rome' }).format(adesso))
  const dpc = await allerta(dati.meteo, ultima?.dati?.allerta)
  // un avviso per bollettino e colore, anche se non si ripete ogni giro
  const allerte = perGiorni(dpc, adesso).map((a: Q) => ({ id: `allerta-${dpc.bollettino.slice(0, 8)}-${a.quando}-${a.livello}`, urgente: true,
    titolo: `Allerta ${COLORI[a.livello]} ${a.quando}`, testo: `Protezione Civile, zona ${a.zona}${a.rischi.length ? `: rischio ${a.rischi.join(', ')}` : ''}.` }))
  const nuovi = daAvvisare([...allerte, ...consigli({ prev, stanze, fuori, aperte, adesso })], mandati, adesso, oraLocale)
  for (const c of nuovi) mandati[c.id] = adesso
  const { error } = await db.from('letture').insert({ dati: { prev: { temp: prev.ora.temp, um: prev.ora.um }, fuori, sensori, mandati, allerta: dpc } })
  if (error) throw new Error(error.message)
  for (const c of nuovi) {
    await avvisa(c.titolo, c.testo)
    if (c.id === 'pioggia') await dillo('pioggia', `${c.titolo}. ${c.testo}`)
  }
  await db.from('letture').delete().lt('t', new Date(adesso - 30 * 864e5).toISOString())
  console.log('meteo ok', Object.keys(sensori).length, nuovi.length)
}

// Lo chiama solo l'orologio del server: non restituisce nulla e non fa nulla se ha appena girato.
Deno.serve((req) => {
  if (req.method !== 'POST') return new Response(null, { status: 405 })
  // deno-lint-ignore no-explicit-any
  ;(globalThis as any).EdgeRuntime.waitUntil(giro().catch((e) => console.error('meteo', String(e))))
  return Response.json({ ok: true })
})
