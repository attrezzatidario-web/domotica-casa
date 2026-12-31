// Alexa -> Claude -> casa. Risponde solo a richieste firmate da Amazon per la nostra skill.
import { createClient } from 'npm:@supabase/supabase-js@2.58.0'
import forge from 'npm:node-forge@1.3.1'
import { aggiorna, chiedeAllarme, comandiTv, correggi, esito, frase, ISTRUZIONI, millanta, parla, racconto, soloNome, STRUMENTO } from './alexa.js'
import { controlla } from './firma.js'
import { ATTESA, leggiAudio, LIVELLI, pronuncia, pulisci, statoDi } from './messaggi.js'
import { daModulo } from '../scene/corsa.js'
import { richiesta } from '../scene/comanda.js'

const url = Deno.env.get('SUPABASE_URL')!, servizio = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const chiave = (Deno.env.get('CLAUDE_CHIAVE') ?? '').trim()
const db = createClient(url, servizio, { auth: { persistSession: false } })
// deno-lint-ignore no-explicit-any
type D = any
// deno-lint-ignore no-explicit-any
const dopo = (p: Promise<unknown>) => (globalThis as any).EdgeRuntime?.waitUntil(p.catch((e) => console.error(String(e))))
const entro = <T>(p: Promise<T>, ms: number, altrimenti: T) => Promise.race([p.catch(() => altrimenti), new Promise<T>((r) => setTimeout(() => r(altrimenti), ms))])

async function chiama(funzione: string, corpo: unknown, altre = {}) {
  const r = await fetch(`${url}/functions/v1/${funzione}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-interno': servizio, ...altre }, body: JSON.stringify(corpo), signal: AbortSignal.timeout(20000) })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.errore ?? `${funzione} ${r.status}`)
  return j
}

async function situazione() {
  const leggi = (f: string) => entro(chiama(f, { azione: 'dispositivi' }).then((j) => j.dispositivi as D[]), 2200, [])
  const [casa, motore, tv, letture, tuya, ewelink, st] = await Promise.all([
    db.from('casa').select('dati').eq('id', 1).single(), db.from('motore').select('dati').eq('id', 1).single(),
    db.from('tv').select('stato,visto').eq('id', 1).maybeSingle(), db.from('letture').select('t,dati').order('t', { ascending: false }).limit(1), leggi('tuya'), leggi('ewelink'),
    db.from('smartthings').select('lavatrice').eq('id', 1).maybeSingle(),
  ])
  const bucato = st.data?.lavatrice?.stato
  const dati = casa.data?.dati ?? {}, l = letture.data?.[0]
  const inLinea = tv.data?.visto && Date.now() - Date.parse(tv.data.visto) < 45000
  return {
    dispositivi: aggiorna(dati.dispositivi ?? [], [...tuya, ...ewelink], daModulo).map((x: D) => (x.tipo === 'lavatrice' && bucato ? { ...x, stato: bucato } : x)) as D[], stanze: dati.stanze ?? [], allarme: motore.data?.dati?.allarme?.fase ?? 'spento',
    tv: inLinea ? tv.data?.stato : null, meteo: l && Date.now() - Date.parse(l.t) < 36e5 ? l.dati.prev : null, adesso: Date.now(),
  }
}

// l'allarme si inserisce passando dalla porta del widget, con una chiave che vive un attimo
async function inserisciAllarme() {
  const { data: m } = await db.from('membri').select('user_id').limit(1).single()
  const k = [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join('')
  const impronta = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(k)))].map((b) => b.toString(16).padStart(2, '0')).join('')
  const { error } = await db.from('widget').insert({ impronta, di: m!.user_id })
  if (error) throw new Error('allarme non raggiungibile')
  try { await chiama('scene', { azione: 'widget-inserisci' }, { 'x-widget': k }) } finally { await db.from('widget').delete().eq('impronta', impronta) }
}

async function agisci(q: D, s: D): Promise<string[]> {
  const lavori: { nome: string; fai: () => Promise<unknown> }[] = []
  for (const a of Array.isArray(q.apparecchi) ? q.apparecchi : []) {
    const x = s.dispositivi.find((y: D) => y.id === a.id), patch = correggi(x, a), r = patch && richiesta(x, patch)
    lavori.push({ nome: x?.nome ?? 'un apparecchio', fai: () => (r ? chiama(r.funzione, r.corpo) : Promise.reject(new Error('non comandabile'))) })
  }
  const tv = comandiTv(q.tv)
  if (tv.length) lavori.push({ nome: 'la TV', fai: async () => {
    const t = (await chiama('smartthings', { azione: 'dispositivi' })).dispositivi.find((d: D) => d.tipo === 'tv')
    if (!t) throw new Error('TV non trovata')
    for (const comando of tv) await chiama('smartthings', { azione: 'comando', id: t.id, comando })
  } })
  if (q.inserisci_allarme === true) lavori.push({ nome: "l'allarme", fai: inserisciAllarme })
  const esiti = await Promise.allSettled(lavori.map((l) => l.fai()))
  return esiti.flatMap((e, i) => { if (e.status === 'fulfilled') return []; console.error('alexa', lavori[i].nome, e.reason?.message); return [lavori[i].nome] })
}

// Claude risponde sempre riempiendo lo strumento: cosi' non puo' ragionare ad alta voce
async function claude(messaggi: D[], casa: string): Promise<D> {
  const corpo = { model: 'claude-haiku-5-5', max_tokens: 700, thinking: { type: 'disabled' }, system: `${ISTRUZIONI}\n\nLA CASA ADESSO\n${casa}`, tools: [STRUMENTO], tool_choice: { type: 'tool', name: 'casa' }, messages: messaggi }
  const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': chiave, 'anthropic-version': '2023-06-01' }, body: JSON.stringify(corpo), signal: AbortSignal.timeout(12000) })
  if (!r.ok) { console.error('claude', r.status, (await r.text()).slice(0, 200)); throw new Error(r.status === 401 ? 'La chiave di Claude non è valida.' : r.status === 400 || r.status === 402 ? 'Claude non risponde: controlla il credito.' : 'Claude non risponde, riprova fra poco.') }
  return ((await r.json()).content as D[]).find((b) => b.type === 'tool_use')?.input ?? {}
}

async function rispondi(domanda: string, ricordi: D[], asciutto = false): Promise<{ risposta: string; q?: D }> {
  if (!chiave) return { risposta: 'Il collegamento funziona, ma manca ancora la chiave di Claude.' }
  const s = await situazione(), casa = racconto(s), messaggi = [...ricordi, { role: 'user', content: domanda }]
  let q = await claude(messaggi, casa)
  if (millanta(q)) { // dice "fatto" senza comando: si richiede una volta, poi si dice la verita'
    console.log('promessa senza comando')
    q = await claude([...ricordi, { role: 'user', content: `${domanda}\n\n(Nota di sistema: metti davvero i comandi in "apparecchi", "tv" o "inserisci_allarme"; senza comando non dire di averlo fatto.)` }], casa)
    if (millanta(q)) q = { risposta: 'Non ho mandato nessun comando. Mi ripeti quale apparecchio?' }
  }
  if (q.inserisci_allarme && !chiedeAllarme(domanda, ricordi)) { delete q.inserisci_allarme; console.log('allarme non richiesto: ignorato') }
  const falliti = asciutto ? [] : await agisci(q, s)
  return { risposta: esito(q, falliti), q }
}

const annota = async (domanda: string, risposta: string) => {
  const { data } = await db.from('alexa').select('richieste').eq('id', 1).single()
  await db.from('alexa').update({ richieste: [{ t: Date.now(), domanda, risposta: risposta.slice(0, 300) }, ...(data?.richieste ?? [])].slice(0, 20) }).eq('id', 1)
}

// il sensore finto si apre, Alexa avvia la routine di quel volume; poi si richiude per la volta dopo
async function chiamaEcho(livello: string) {
  const { data: s } = await db.from('smartthings').select('at,voci').eq('id', 1).single(), id = s?.voci?.[livello]
  if (!s?.at || !id) throw new Error('sensore non pronto')
  const metti = async (value: string) => {
    const r = await fetch(`https://api.smartthings.com/v1/virtualdevices/${id}/events`, { method: 'POST', headers: { Authorization: 'Bearer ' + s.at, 'Content-Type': 'application/json' }, body: JSON.stringify({ deviceEvents: [{ component: 'main', capability: 'contactSensor', attribute: 'contact', value }] }), signal: AbortSignal.timeout(10000) })
    if (!r.ok) throw new Error('SmartThings ' + r.status)
  }
  await metti('closed') // se un altro messaggio l'ha lasciato aperto, senza questo non scatterebbe
  await new Promise((r) => setTimeout(r, 400))
  await metti('open')
  dopo(new Promise((r) => setTimeout(r, 6000)).then(() => metti('closed')))
}

async function lascia(r: D, di: string) {
  const testo = pulisci(r.testo), audio = r.audio ? leggiAudio(r.audio) : null, livello = LIVELLI.includes(r.livello) ? r.livello : 'medio'
  if (r.audio ? !audio : !testo) return { errore: r.audio ? 'Registrazione non valida' : 'Il messaggio è vuoto' }
  // si tolgono le registrazioni di ieri: servono solo il tempo di essere dette
  const { data: vecchi } = await db.from('messaggi').select('id,file').not('file', 'is', null).lt('t', new Date(Date.now() - 864e5).toISOString())
  if (vecchi?.length) { await db.storage.from('messaggi').remove(vecchi.map((v) => v.file)); await db.from('messaggi').update({ file: null }).in('id', vecchi.map((v) => v.id)) }
  const id = crypto.randomUUID(), file = audio ? `${id}.mp3` : null
  if (audio) { const { error } = await db.storage.from('messaggi').upload(file!, audio, { contentType: 'audio/mpeg' }); if (error) { console.error('archivio', error.message); return { errore: 'Registrazione non salvata' } } }
  const { error } = await db.from('messaggi').insert({ id, di, livello, testo: audio ? null : testo, file })
  if (error) return { errore: 'Messaggio non salvato' }
  try { await chiamaEcho(livello) } catch (e) { console.error('echo', String(e)); await db.from('messaggi').update({ errore: String(e).slice(0, 100) }).eq('id', id); return { errore: 'Non riesco ad avvisare l’Echo, riprova fra poco' } }
  return { id }
}

// i messaggi in attesa, presi una volta sola
async function inAttesa() {
  const { data } = await db.from('messaggi').update({ detto: new Date().toISOString() }).is('detto', null).is('errore', null).gt('t', new Date(Date.now() - ATTESA).toISOString()).select('t,testo,file')
  const voci: D[] = []
  for (const m of (data ?? []).sort((a, b) => Date.parse(a.t) - Date.parse(b.t)).slice(0, 5)) {
    if (!m.file) { voci.push({ testo: m.testo }); continue }
    const { data: u } = await db.storage.from('messaggi').createSignedUrl(m.file, 300)
    if (u?.signedUrl) voci.push({ audio: u.signedUrl })
  }
  return voci
}

// la nostra app legge le ultime richieste; con la chiave di prova si fa una domanda senza toccare la casa
const testate = { 'Access-Control-Allow-Origin': 'https://attrezzatidario-web.github.io', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS', Vary: 'Origin' }
async function daNoi(req: Request, testo: string) {
  const r = JSON.parse(testo), dai = (d: unknown, status = 200) => Response.json(d, { status, headers: testate })
  const { data: a } = await db.from('alexa').select('richieste,prova').eq('id', 1).single()
  if (r.azione === 'prova' && r.messaggio) return a?.prova && a.prova.length > 30 && req.headers.get('x-prova') === a.prova ? dai(r.messaggio === 'leggi' ? pronuncia(await inAttesa()) : await lascia(r.messaggio, null as unknown as string)) : dai({}, 401)
  if (r.azione === 'prova') return a?.prova && a.prova.length > 30 && req.headers.get('x-prova') === a.prova ? dai(await rispondi(String(r.domanda).slice(0, 300), [], true)) : dai({}, 401)
  const { data: chi } = await db.auth.getUser((req.headers.get('authorization') ?? '').replace(/^Bearer /, ''))
  if (!chi?.user) return dai({ errore: 'Accesso richiesto' }, 401)
  const { data: membro } = await db.from('membri').select('user_id').eq('user_id', chi.user.id).maybeSingle()
  if (!membro) return dai({ errore: 'Non sei tra le persone di casa' }, 403)
  if (r.azione === 'messaggio') { const e = await lascia(r, chi.user.id); return dai(e, e.errore ? 400 : 200) }
  if (r.azione === 'esito') {
    const { data: m } = await db.from('messaggi').select('t,detto,errore').eq('id', String(r.id)).maybeSingle()
    return dai({ stato: m ? statoDi(m, Date.now()) : 'errore' })
  }
  return r.azione === 'richieste' ? dai({ richieste: a?.richieste ?? [] }) : dai({ errore: 'Richiesta non valida' }, 400)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: testate })
  if (req.method !== 'POST') return new Response(null, { status: 405 })
  const testo = await req.text()
  if (!req.headers.has('signaturecertchainurl')) return daNoi(req, testo).catch(() => new Response(null, { status: 400 }))
  try { await controlla({ indirizzo: req.headers.get('signaturecertchainurl') ?? '', firma: req.headers.get('signature-256') ?? '', testo, forge }) }
  catch (e) { console.error('firma', String(e)); return new Response(null, { status: 400 }) }
  const j = JSON.parse(testo), skill = j.context?.System?.application?.applicationId ?? j.session?.application?.applicationId
  const { data: conf } = await db.from('alexa').select('skill').eq('id', 1).single()
  if (!conf?.skill || conf.skill !== skill) { console.error('skill sconosciuta'); return new Response(null, { status: 400 }) }

  const q = j.request, nome = q.intent?.name ?? ''
  if (q.type === 'SessionEndedRequest') { if (q.error) console.error('alexa', JSON.stringify(q.error)); return Response.json({ version: '1.0', response: {} }) }
  if (q.type === 'LaunchRequest') {
    const voci = await entro(inAttesa(), 5000, [])
    if (voci.length) return Response.json(pronuncia(voci))
  }
  if (q.type === 'LaunchRequest') return Response.json(parla('Dimmi.', { aperta: true }))
  if (['AMAZON.StopIntent', 'AMAZON.CancelIntent', 'AMAZON.NavigateHomeIntent'].includes(nome)) return Response.json(parla('A dopo.'))
  if (nome === 'AMAZON.HelpIntent') return Response.json(parla('Puoi dirmi, per esempio: spegni tutte le luci, che temperatura c’è in camera, oppure farmi una domanda qualsiasi. Cosa ti serve?', { aperta: true }))
  const ricordi: D[] = Array.isArray(j.session?.attributes?.ricordi) ? j.session.attributes.ricordi : []
  const domanda = nome === 'AMAZON.YesIntent' ? 'sì' : nome === 'AMAZON.NoIntent' ? 'no' : frase(q.intent)
  if (!domanda) return Response.json(parla('Non ho sentito bene, ripeti?', { aperta: true, ricordi }))

  if (soloNome(domanda)) return Response.json(parla('Dimmi.', { aperta: true, ricordi }))

  // Alexa aspetta al massimo 8 secondi: se si tarda, il comando va avanti lo stesso
  const lavoro = rispondi(domanda, ricordi).then((r) => r.risposta).catch((e) => String(e.message))
  dopo(lavoro.then((r) => annota(domanda, r)))
  const risposta = await entro(lavoro, 6800, '')
  if (!risposta) return Response.json(parla('Ci sto mettendo più del solito. Se era un comando lo sto finendo, altrimenti richiedimelo.', { aperta: true, ricordi }))
  // "chiedi a casa nostra di..." e' una richiesta sola: si risponde e si chiude
  const aperta = !j.session?.new || risposta.trim().endsWith('?')
  return Response.json(parla(risposta, { aperta, ricordi: [...ricordi, { role: 'user', content: domanda }, { role: 'assistant', content: risposta.slice(0, 600) }] }))
})
