// Motore di scene e allarme: gira sul server, anche con l'app chiusa.
import { createClient } from 'npm:@supabase/supabase-js@2.58.0'
import webpush from 'npm:web-push@3.6.7'
import { confermato, inserisci, richiesta, scaduto, scatta, sceneDellOra, sceneDelSensore, SPENTO, VUOTE, type Azione, type Regole, type Scena, type Stato } from './motore.ts'
import { impronta, riassunto } from './widget.ts'
import { casaMuta, segui, type Rete } from './rete.ts'
import { accese, tvAccesa } from './vacanza.js'

const url = Deno.env.get('SUPABASE_URL')!, servizio = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const db = createClient(url, servizio, { auth: { persistSession: false } })
const APP = 'https://attrezzatidario-web.github.io'
const testate = { 'Access-Control-Allow-Origin': APP, 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS', Vary: 'Origin' }
const rispondi = (dati: unknown, status = 200) => Response.json(dati, { status, headers: testate })
const dorme = (ms: number) => new Promise((r) => setTimeout(r, ms))
// deno-lint-ignore no-explicit-any
const dopo = (p: Promise<unknown>) => (globalThis as any).EdgeRuntime?.waitUntil(p.catch((e) => console.error(String(e))))

async function chiama(funzione: string, corpo: unknown) {
  const r = await fetch(`${url}/functions/v1/${funzione}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-interno': servizio }, body: JSON.stringify(corpo), signal: AbortSignal.timeout(30000) })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.errore ?? `${funzione} ${r.status}`)
  return j
}

const regole = async (): Promise<Regole> => ({ ...VUOTE, ...(await db.from('scene').select('dati').eq('id', 1).single()).data?.dati })
// deno-lint-ignore no-explicit-any
const casa = async () => ((await db.from('casa').select('dati').eq('id', 1).single()).data?.dati?.dispositivi ?? []) as any[]
type Memoria = { allarme: Stato; fatte: Record<string, string>; visti: Record<string, number>; diario: { t: number; testo: string }[]; rete: Rete; vacanza: string[] }
async function memoria(): Promise<Memoria> {
  const d = (await db.from('motore').select('dati').eq('id', 1).single()).data?.dati ?? {}
  return { allarme: d.allarme ?? SPENTO, fatte: d.fatte ?? {}, visti: d.visti ?? {}, diario: d.diario ?? [], rete: d.rete ?? {}, vacanza: d.vacanza ?? [] }
}
// modifica la memoria solo se nessuno l'ha cambiata nel frattempo; altrimenti rilegge e riprova
async function cambia<T>(fai: (m: Memoria) => T): Promise<T> {
  for (let giro = 0; giro < 8; giro++) {
    const { data } = await db.from('motore').select('dati, versione').eq('id', 1).single()
    const d = data!.dati ?? {}
    const m: Memoria = { allarme: d.allarme ?? SPENTO, fatte: d.fatte ?? {}, visti: d.visti ?? {}, diario: d.diario ?? [], rete: d.rete ?? {}, vacanza: d.vacanza ?? [] }
    const esito = fai(m)
    const { data: scritto } = await db.from('motore').update({ dati: m, versione: data!.versione + 1 }).eq('id', 1).eq('versione', data!.versione).select('id')
    if (scritto?.length) return esito
    await dorme(100)
  }
  throw new Error('memoria occupata')
}
const annota = (testo: string) => cambia((m) => { m.diario = [{ t: Date.now(), testo }, ...m.diario].slice(0, 30) })

async function chiaviAvvisi() {
  let { data } = await db.from('segreti').select('dati').eq('id', 1).single()
  if (!data?.dati?.publicKey) {
    await db.from('segreti').update({ dati: webpush.generateVAPIDKeys() }).eq('id', 1).eq('dati', '{}')
    data = (await db.from('segreti').select('dati').eq('id', 1).single()).data
  }
  return data!.dati as { publicKey: string; privateKey: string }
}
async function avvisa(titolo: string, testo: string) {
  const k = await chiaviAvvisi(), { data } = await db.from('telefoni').select('endpoint, dati')
  webpush.setVapidDetails(APP + '/domotica-casa/', k.publicKey, k.privateKey)
  const esiti = await Promise.allSettled((data ?? []).map((t) => webpush.sendNotification(t.dati, JSON.stringify({ titolo, testo }), { TTL: 3600, urgency: 'high' }).catch(async (e) => {
    if (e.statusCode === 404 || e.statusCode === 410) await db.from('telefoni').delete().eq('endpoint', t.endpoint)
    throw e
  })))
  return { inviati: esiti.filter((r) => r.status === 'fulfilled').length, telefoni: data?.length ?? 0 }
}

// deno-lint-ignore no-explicit-any
async function sirena(x: any, suona: boolean) {
  const impostazioni = x?.stato?.impostazioni
  if (!x?.ewelink || !impostazioni) return
  // prima si azzera: cosi' riparte anche se l'ultima volta e' rimasta segnata
  if (suona) await chiama('ewelink', { azione: 'prova', id: x.ewelink.id, suona: false, impostazioni })
  await chiama('ewelink', { azione: 'prova', id: x.ewelink.id, suona, impostazioni })
}
async function sirene(r: Regole, suona: boolean) {
  const d = await casa()
  const esiti = await Promise.allSettled(r.allarme.sirene.map((id) => sirena(d.find((x) => x.id === id), suona)))
  for (const e of esiti) if (e.status === 'rejected') await annota(`Sirena non riuscita: ${e.reason.message}`)
}

// deno-lint-ignore no-explicit-any
const tutteLeSirene = async (): Promise<string[]> => (await casa()).filter((x: any) => x.tipo === 'sirena').map((x: any) => x.id)

// tasto panico: subito tutte le sirene, tutte le luci e l'avviso. Si ferma con "Disinserisci"
async function panico(r: Regole) {
  await cambia((m) => { m.allarme = { fase: 'scattato', causa: 'panico', suonata: Date.now() } })
  await annota('PANICO premuto')
  const d = await casa()
  const lavori = d.flatMap((x) => {
    if (x.tipo === 'sirena') return [{ nome: x.nome, fai: () => (x.stato?.impostazioni ? sirena(x, true) : Promise.reject(new Error('apri le sue impostazioni nell\'app'))) }]
    const q = x.tipo === 'luce' && richiesta(x, { on: true, lum: 100 })
    return q ? [{ nome: x.nome, fai: () => chiama(q.funzione, q.corpo) }] : []
  })
  const [, ...esiti] = await Promise.allSettled([avvisa('PANICO', 'Tasto panico premuto in casa'), ...lavori.map((l) => l.fai())])
  const falliti = esiti.flatMap((e, i) => (e.status === 'rejected' ? [`${lavori[i].nome}: ${e.reason.message}`] : []))
  if (!d.some((x) => x.tipo === 'sirena')) falliti.push('nessuna sirena collegata')
  if (falliti.length) await annota(`Panico: ${falliti.join('; ')}`)
  return falliti
}

async function allarme(r: Regole, inserito: boolean) {
  const nuovo = inserito ? inserisci(r.allarme, Date.now()) : SPENTO
  const prima = await cambia((m) => { const p = m.allarme; m.allarme = nuovo; return p })
  await annota(inserito ? 'Allarme inserito' : 'Allarme disinserito')
  // dopo il panico vanno zittite tutte, anche quelle che l'allarme non usa
  if (!inserito && (prima.fase === 'scattato' || prima.fase === 'ingresso')) await sirene(prima.causa === 'panico' ? { ...r, allarme: { ...r.allarme, sirene: await tutteLeSirene() } } : r, false)
  return nuovo
}

async function esegui(r: Regole, scena: Scena) {
  const d = await casa()
  await annota(`Scena: ${scena.nome}`)
  const esiti = await Promise.allSettled(scena.azioni.map(async (a: Azione) => {
    if (a.tipo === 'notifica') return await avvisa(scena.nome, a.testo || scena.nome)
    if (a.tipo === 'allarme') return await allarme(r, a.inserito)
    const x = d.find((y) => y.id === a.id)
    if (!x) return
    if (a.tipo === 'sirena') return await sirena(x, true)
    const q = richiesta(x, a.patch)
    if (q) return await chiama(q.funzione, q.corpo).catch((e) => { throw new Error(`${x.nome}: ${e.message}`) })
  }))
  const falliti = esiti.flatMap((e) => (e.status === 'rejected' ? [e.reason.message] : []))
  if (falliti.length) await annota(`${scena.nome}: ${falliti.join('; ')}`)
  return falliti
}

// deno-lint-ignore no-explicit-any
const nomeDi = (d: any[], id?: string) => d.find((x) => x.id === id)?.nome ?? 'un sensore'
async function suona(r: Regole, st: Stato) {
  const nome = nomeDi(await casa(), st.causa)
  await annota(`Allarme scattato: ${nome}`)
  await Promise.all([sirene(r, true), avvisa('ALLARME', `Scattato: ${nome}`)])
}
// finito il ritardo di ingresso: suona se nessuno ha disinserito
async function alTermine() {
  const nuovo = await cambia((m) => { const n = scaduto(m.allarme, Date.now()); if (n) m.allarme = n; return n })
  if (nuovo) await suona(await regole(), nuovo)
}

// un sensore di eWeLink avvisa: l'indirizzo non e' segreto, quindi si controlla su eWeLink prima di agire
async function sensore(id: string) {
  const x = (await casa()).find((y) => y.id === id)
  if (!x?.ewelink || !['sensore', 'movimento'].includes(x.tipo)) return 'sconosciuto'
  const nuovo = await cambia((m) => { if (Date.now() - (m.visti[id] ?? 0) < 10000) return false; m.visti[id] = Date.now(); return true })
  if (!nuovo) return 'gia visto'
  const { dispositivi } = await chiama('ewelink', { azione: 'dispositivi' })
  // deno-lint-ignore no-explicit-any
  const letto = dispositivi.find((v: any) => v.id === x.ewelink.id)
  if (!confermato(letto, Date.now())) { console.log('avviso non confermato', x.tipo, !!letto?.scattato); return 'non confermato' }
  const r = await regole()
  const { stato, fai } = await cambia((m) => { const e = scatta(r.allarme, m.allarme, id, Date.now()); m.allarme = e.stato; return e })
  if (fai === 'suona') await suona(r, stato)
  if (fai === 'attendi') {
    await annota(`${x.nome}: parte il conto alla rovescia`)
    await avvisa('Allarme', `${x.nome}: disinserisci entro ${Math.round((stato.scade! - Date.now()) / 1000)} secondi`)
    dopo(dorme(Math.max(0, stato.scade! - Date.now()) + 200).then(alTermine))
  }
  for (const s of sceneDelSensore(r, id, stato)) await esegui(r, s)
  return 'ok'
}

// ogni due minuti: la casa risponde ancora? (se la lettura fallisce non si conclude nulla)
async function rete() {
  if (new Date().getMinutes() % 2) return
  const letti = await chiama('ewelink', { azione: 'dispositivi' }).then((j) => j.dispositivi, () => null)
  const muta = casaMuta(letti)
  // deno-lint-ignore no-explicit-any
  console.log('rete', muta, letti?.filter((x: any) => x.online !== false).length, letti?.length)
  const cosa = await cambia((m) => { const e = segui(m.rete, muta, Date.now()); m.rete = e.stato; return e.avvisa })
  if (!cosa) return
  const testo = cosa === 'manca' ? 'A casa manca internet o la corrente' : 'La casa è di nuovo collegata'
  await annota(testo)
  await avvisa('Casa', testo)
}

// la TV passa da SmartThings: si accende sul canale TV, al volume scelto nell'app
async function comandaTv(on: boolean, volume: number) {
  // deno-lint-ignore no-explicit-any
  const leggi = async () => (await chiama('smartthings', { azione: 'dispositivi', cerca: true })).dispositivi.find((d: any) => d.tipo === 'tv')
  const t = await leggi()
  if (!t) throw new Error('TV non trovata')
  const manda = (comando: unknown) => chiama('smartthings', { azione: 'comando', id: t.id, comando })
  if (!on) { await manda({ accesa: false }); return true }
  if (!t.accesa || !t.online) { await manda({ accesa: true }); await dorme(12000) }
  if (!(await leggi())?.accesa) return false
  await manda({ volume })
  // deno-lint-ignore no-explicit-any
  const canali = t.sorgenti?.find((s: any) => /^d?tv$/i.test(s.id))
  if (canali) await manda({ sorgente: canali.id }).catch((e) => console.error('sorgente', String(e)))
  await dorme(4000)
  await manda({ volume }) // appena accesa puo' perdersi il primo
  return true
}

// modalita' vacanza: con l'allarme inserito la sera le luci vanno a turno, come se ci fosse qualcuno
async function vacanza(r: Regole) {
  const m = await memoria()
  if (m.allarme.fase === 'scattato') return // durante un allarme le luci non si toccano
  // tornati a casa: le luci restano come sono, si dimentica solo quali aveva acceso
  if (m.allarme.fase === 'spento') { if (m.vacanza.length) await cambia((x) => { x.vacanza = [] }); return }
  if (!r.allarme.vacanza && !m.vacanza.length) return
  const dati = (await db.from('casa').select('dati').eq('id', 1).single()).data?.dati
  // deno-lint-ignore no-explicit-any
  const luci = (dati?.dispositivi ?? []).filter((x: any) => x.tipo === 'luce' && (x.tuya || x.ewelink) && (!r.allarme.luci || r.allarme.luci.includes(x.id)))
  // deno-lint-ignore no-explicit-any
  const voluta: string[] = r.allarme.vacanza ? accese(luci.map((x: any) => x.id), Date.now(), dati?.meteo?.lat, dati?.meteo?.lon) : []
  // deno-lint-ignore no-explicit-any
  const tv = (dati?.dispositivi ?? []).find((x: any) => x.tipo === 'tv')
  if (tv && r.allarme.vacanza && r.allarme.tv && tvAccesa(Date.now())) voluta.push(tv.id)
  const ora = new Set(m.vacanza)
  for (const id of new Set([...m.vacanza, ...voluta])) {
    const on = voluta.includes(id)
    if (on === ora.has(id)) continue
    // deno-lint-ignore no-explicit-any
    const x = (dati?.dispositivi ?? []).find((y: any) => y.id === id), q = x && richiesta(x, { on })
    if (x?.tipo === 'tv') {
      // se SmartThings rifiuta si riprova ogni 5 minuti; se la TV non da' segni si segna lo stesso, cosi' poi si spegne
      if (new Date().getMinutes() % 5 && m.fatte.tv) continue
      try {
        const volume = Math.min(40, Math.max(1, Math.round(Number(r.allarme.volumeTv) || 12))), ok = await comandaTv(on, volume)
        if (on) ora.add(id); else ora.delete(id)
        await cambia((y) => { delete y.fatte.tv })
        await annota(ok ? `Vacanza: ${on ? `accendo la TV a volume ${volume}` : 'spengo la TV'}` : 'Vacanza: la TV non risponde, forse è senza corrente')
      } catch (e) {
        console.error('vacanza tv', String(e))
        if (!m.fatte.tv) { await cambia((y) => { y.fatte.tv = 'rifiutato' }); await annota('Vacanza: comando alla TV non riuscito, riprovo') }
      }
      continue
    }
    try {
      if (q) await chiama(q.funzione, q.corpo)
      if (on) ora.add(id); else ora.delete(id)
      if (x) await annota(`Vacanza: ${on ? 'accendo' : 'spengo'} ${x.nome}`)
    } catch (e) { console.error('vacanza', String(e)) } // si riprova al giro dopo
  }
  await cambia((x) => { x.vacanza = x.allarme.fase === 'spento' ? [] : [...ora] })
}

// ogni minuto: scene a orario e conti alla rovescia rimasti in sospeso
async function giro() {
  await alTermine()
  await rete().catch((e) => console.error('rete', String(e)))
  const r = await regole()
  const partono = await cambia((m) => { const p = sceneDellOra(r, Date.now(), m.fatte, m.allarme); for (const x of p) m.fatte[x.scena.id] = x.segno; return p })
  for (const x of partono) await esegui(r, x.scena)
  await vacanza(r)
}

// il widget ha una chiave sua: legge, inserisce e disinserisce l'allarme, nient'altro (chiesto da Dario)
async function widget(chiave: string, azione: unknown) {
  const { data: k } = await db.from('widget').select('di').eq('impronta', await impronta(chiave)).maybeSingle()
  const membro = k && (await db.from('membri').select('user_id').eq('user_id', k.di).maybeSingle()).data
  if (!membro) return rispondi({ errore: 'Chiave del widget non valida: rifai lo script nell\'app' }, 401)
  await alTermine()
  const r = await regole()
  let st = (await memoria()).allarme
  if (azione === 'widget-inserisci') {
    if (!r.allarme.sensori.length) return rispondi({ errore: 'Scegli prima nell\'app cosa controlla l\'allarme' }, 409)
    // gia' inserito o scattato: non si riparte da capo, altrimenti si fermerebbe il conto alla rovescia
    if (st.fase === 'spento') st = await allarme(r, true)
  } else if (azione === 'widget-disinserisci') {
    if (st.fase !== 'spento') st = await allarme(r, false)
  } else if (azione !== 'widget') return rispondi({ errore: 'Richiesta non valida' }, 400)
  const letti = await chiama('ewelink', { azione: 'dispositivi' }).then((j) => j.dispositivi, () => null)
  return rispondi({ allarme: st, sensori: riassunto(await casa(), r.allarme.sensori, letti), uscita: r.allarme.uscita })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: testate })
  try {
    const s = new URL(req.url).searchParams.get('s')
    if (s && /^[\w-]{1,40}$/.test(s)) { dopo(sensore(s).then((e) => console.log('sensore', s, e))); return rispondi({ ok: true }) }
    if (req.method !== 'POST') return rispondi({ errore: 'Metodo non ammesso' }, 405)
    const q = await req.json().catch(() => ({}))
    if (q.azione === 'giro') { dopo(giro()); return rispondi({ ok: true }) }
    const chiaveWidget = req.headers.get('x-widget')
    if (chiaveWidget) return await widget(chiaveWidget, q.azione)

    const { data: chi } = await db.auth.getUser((req.headers.get('Authorization') ?? '').replace(/^Bearer /, ''))
    if (!chi?.user) return rispondi({ errore: 'Accesso richiesto' }, 401)
    const { data: membro } = await db.from('membri').select('user_id').eq('user_id', chi.user.id).maybeSingle()
    if (!membro) return rispondi({ errore: 'Non sei tra le persone di casa' }, 403)

    if (q.azione === 'stato') { await alTermine(); const m = await memoria(); return rispondi({ allarme: m.allarme, diario: m.diario, chiave: (await chiaviAvvisi()).publicKey }) }
    if (q.azione === 'widget-chiave') {
      // una chiave per persona: rifarla spegne quella di prima
      const chiave = [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join('')
      await db.from('widget').delete().eq('di', chi.user.id)
      const { error } = await db.from('widget').insert({ impronta: await impronta(chiave), di: chi.user.id })
      if (error) throw new Error('Chiave non salvata')
      return rispondi({ chiave })
    }
    if (q.azione === 'allarme' && typeof q.inserito === 'boolean') return rispondi({ allarme: await allarme(await regole(), q.inserito) })
    if (q.azione === 'panico') return rispondi({ falliti: await panico(await regole()) })
    if (q.azione === 'esegui') {
      const r = await regole(), scena = r.scene.find((x) => x.id === q.id)
      if (!scena) return rispondi({ errore: 'Scena non trovata' }, 404)
      return rispondi({ falliti: await esegui(r, scena) })
    }
    if (q.azione === 'telefono' && /^https:\/\/[\w.-]+\.(apple\.com|googleapis\.com|mozilla\.com|windows\.com)\//.test(q.dati?.endpoint) && q.dati?.keys?.p256dh && q.dati?.keys?.auth) {
      await db.from('telefoni').upsert({ endpoint: q.dati.endpoint, dati: q.dati, di: chi.user.id })
      return rispondi(await avvisa('Casa', 'Avvisi attivi su questo dispositivo'))
    }
    return rispondi({ errore: 'Richiesta non valida' }, 400)
  } catch (err: any) {
    console.error(String(err))
    return rispondi({ errore: err.message }, 502)
  }
})
