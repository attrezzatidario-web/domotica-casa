import { useEffect, useRef, useState } from 'react'
import { BellRing, ChevronRight, Clock, DoorOpen, Hand, PersonStanding, Play, Plus, ShieldCheck, Lightbulb, ShieldOff } from 'lucide-react'
import { attivaAvvisi, azioneNuova, comandati, eseguiScena, faseAllarme, fraseAzioni, fraseFascia, fraseQuando, GIORNI, idee, inserisciAllarme, leggiRegole, manca, nomeAuto, salvaRegole, sensori, ultimeRegole } from '../lib/scene.js'
import { inFascia } from '../../supabase/functions/scene/fascia.js'
import { Finestra, Segmenti } from './Base.jsx'
import { ICONE } from './Dispositivo.jsx'
import Widget from './Widget.jsx'

const RITARDI = [0, 10, 20, 30, 45, 60]
const ora = (t) => new Date(t).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const vuota = () => ({ id: Date.now().toString(36), nome: '', attiva: true, quando: null, azioni: [] })

const Levetta = ({ nome, acceso, cambia }) => (
  <label><span>{nome}</span><input type="checkbox" role="switch" className="levetta" checked={acceso} onChange={(e) => cambia(e.target.checked)} /></label>
)
const Scelta = ({ nome, valore, voci, cambia }) => (
  <label><span>{nome}</span><select value={valore} onChange={(e) => cambia(e.target.value)}>{voci.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
)
// riquadro grande da toccare: un'icona, un nome, acceso quando e' scelto
const Riquadro = ({ Icona, nome, scelto, tocca }) => (
  <button className="riquadro" aria-pressed={!!scelto} onClick={tocca}><Icona className="ico" aria-hidden /><b>{nome}</b></button>
)
const Giorni = ({ scelti, cambia }) => (
  <div className="giorni" role="group" aria-label="Giorni">
    {GIORNI.map((g, i) => <button key={i} aria-pressed={scelti.includes(i + 1)} onClick={() => cambia(scelti.includes(i + 1) ? scelti.filter((n) => n !== i + 1) : [...scelti, i + 1].sort())}>{g}</button>)}
  </div>
)
const iconaQuando = (q, casa) => q.tipo === 'orario' ? Clock : q.tipo === 'tasto' ? Hand : casa.dispositivi.find((x) => x.id === q.id)?.tipo === 'movimento' ? PersonStanding : DoorOpen

export default function Scene({ casa, motore, rileggi, mostra, diario, chiudi }) {
  const [regole, setRegole] = useState(ultimeRegole)
  const [bozza, setBozza] = useState(null) // { scena, passo }
  const [regolaAllarme, setRegolaAllarme] = useState(false)
  const [widget, setWidget] = useState(false)
  const [aspetta, setAspetta] = useState(false)
  const [, batti] = useState(0)
  const guai = (e) => mostra({ testo: e.message })
  useEffect(() => { leggiRegole().then(setRegole, guai) }, [])
  // il conto alla rovescia scorre; alla fine si chiede al server com'e' andata
  const fase = faseAllarme(motore?.allarme)
  useEffect(() => {
    if (!['ingresso', 'inserito'].includes(motore?.allarme?.fase)) return
    const t = setInterval(() => { batti((n) => n + 1); const a = motore?.allarme; if (a?.fase === 'ingresso' && Date.now() > a.scade + 1500) rileggi() }, 1000)
    return () => clearInterval(t)
  }, [motore, rileggi])

  const salva = async (nuove) => {
    const prima = regole
    setRegole(nuove)
    try { await salvaRegole(nuove); return true } catch (e) { setRegole(prima); guai(e); return false }
  }
  const fai = async (lavoro) => { setAspetta(true); try { await lavoro() } catch (e) { guai(e) } setAspetta(false) }

  const a = regole?.allarme
  const metti = (cosa) => salva({ ...regole, allarme: { ...a, ...cosa } })
  const gira = (lista, id, si) => (si ? [...lista, id] : lista.filter((x) => x !== id))
  const metteScena = (s) => salva({ ...regole, scene: regole.scene.some((y) => y.id === s.id) ? regole.scene.map((y) => (y.id === s.id ? s : y)) : [...regole.scene, s] })
  const avvia = (s) => fai(async () => {
    const { falliti } = await eseguiScena(s.id)
    mostra({ testo: falliti.length ? falliti.join('; ') : `${s.nome}: fatto` })
    rileggi()
  })
  const esempi = regole ? idee(casa).filter((i) => !regole.scene.some((s) => s.nome === i.nome)) : []
  const Scudo = fase.acceso ? ShieldCheck : ShieldOff
  const luci = casa.dispositivi.filter((x) => x.tipo === 'luce' && (x.tuya || x.ewelink))
  const scelte = a?.luci ?? luci.map((x) => x.id)

  return (
    <>
      <Finestra titolo="Scene e allarme" larga nascosta={!!bozza || regolaAllarme || widget} chiudi={chiudi}>
        {!regole ? <p className="vuoto centro">Un momento…</p> : (
          <div className="pila">
            <section className={`scheda ${fase.acceso ? 'armata' : ''}`}>
              <div className="scheda-testa">
                <Scudo className="ico" aria-hidden />
                <div aria-live="polite"><b className={fase.urgente ? 'allerta' : ''}>{fase.urgente || fase.testo.startsWith('Si ') ? fase.testo : fase.acceso ? 'Allarme inserito' : 'Allarme spento'}</b>
                  <small>{a.sensori.length ? `Controlla ${a.sensori.length} ${a.sensori.length === 1 ? 'sensore' : 'sensori'}` : 'Nessun sensore scelto'}</small></div>
              </div>
              <button className={`btn pieno ${fase.acceso ? 'rosso' : ''}`} disabled={aspetta}
                onClick={() => (!fase.acceso && !a.sensori.length ? setRegolaAllarme(true) : fai(async () => { await inserisciAllarme(!fase.acceso); await rileggi() }))}>
                {fase.acceso ? 'Disinserisci' : 'Inserisci'}
              </button>
              <button className="btn" onClick={() => setRegolaAllarme(true)}>Cosa controlla</button>
              <button className="btn" onClick={() => setWidget(true)}>Widget per iPhone</button>
            </section>

            <section className="scheda">
              <div className="elenco piatto"><Levetta nome="Modalità vacanza" acceso={!!a.vacanza} cambia={(si) => metti({ vacanza: si })} /></div>
              <p className="vuoto">{!a.vacanza ? 'Con l\'allarme inserito, la sera accende le luci a turno come se fossi a casa.'
                : fase.acceso ? 'Attiva: la sera le luci vanno a turno.' : 'Pronta: parte quando inserisci l\'allarme.'}</p>
              {a.vacanza && <div className="riquadri">{luci.map((x) => <Riquadro key={x.id} Icona={Lightbulb} nome={x.nome} scelto={scelte.includes(x.id)} tocca={() => metti({ luci: gira(scelte, x.id, !scelte.includes(x.id)) })} />)}</div>}
              {a.vacanza && casa.dispositivi.some((x) => x.tipo === 'tv') && <div className="elenco piatto">
                <Levetta nome="Accendi anche la TV" acceso={!!a.tv} cambia={(si) => metti({ tv: si })} />
                {a.tv && <Scelta nome="Volume della TV" valore={a.volumeTv ?? 12} voci={[5, 8, 10, 12, 15, 18, 20, 25, 30].map((n) => [n, n])} cambia={(v) => metti({ volumeTv: +v })} />}
              </div>}
              {a.vacanza && a.tv && <p className="vuoto">Un po' la mattina, un po' dopo pranzo e la sera fin verso le 22:30, con orari diversi ogni giorno.</p>}
            </section>

            <section className="pila">
              <div className="sez"><h2>Le tue scene</h2></div>
              {!regole.scene.length && <p className="vuoto centro">Una scena fa succedere qualcosa da sola. Creane una o parti da un esempio.</p>}
              {regole.scene.map((s) => {
                const Icona = iconaQuando(s.quando, casa)
                return (
                  <div key={s.id} className={`carta-scena ${s.attiva ? '' : 'spenta'}`}>
                    <button className="carta-testo" onClick={() => setBozza({ scena: s, passo: 3 })}>
                      <Icona className="ico" aria-hidden />
                      <span><b>{s.nome}</b><small>{fraseQuando(s.quando, casa)} → {fraseAzioni(s.azioni, casa)}</small>
                        {s.fascia && <small>{fraseFascia(s.fascia)}{s.attiva && !inFascia(s.fascia, Date.now()) ? ' · ora in pausa' : ''}</small>}</span>
                    </button>
                    <button className="tondo piccolo" aria-label={`Avvia ora ${s.nome}`} disabled={aspetta} onClick={() => avvia(s)}><Play className="ico" aria-hidden /></button>
                    <input type="checkbox" role="switch" className="levetta" aria-label={`${s.nome} attiva`} checked={s.attiva} onChange={(e) => metteScena({ ...s, attiva: e.target.checked })} />
                  </div>
                )
              })}
              <button className="btn pieno" onClick={() => setBozza({ scena: vuota(), passo: 1 })}><Plus className="ico" aria-hidden /> Nuova scena</button>
            </section>

            {esempi.length > 0 && (
              <section>
                <div className="sez"><h2>Esempi pronti</h2></div>
                <div className="elenco">{esempi.map((i) => (
                  <button key={i.nome} className="riga idea" onClick={() => setBozza({ scena: { ...vuota(), ...i }, passo: 3 })}>
                    <span><b>{i.nome}</b><small>{fraseQuando(i.quando, casa)} → {fraseAzioni(i.azioni, casa)}</small></span>
                    <ChevronRight className="ico freccia" aria-hidden />
                  </button>
                ))}</div>
              </section>
            )}

            {motore?.diario?.length > 0 && (
              <section>
                <div className="sez"><h2>Ultimi eventi</h2></div>
                <div className="elenco">{motore.diario.slice(0, 5).map((d, i) => <div key={i} className="riga evento"><span>{d.testo}</span><small>{ora(d.t)}</small></div>)}</div>
                {diario && <button className="btn sotto" onClick={diario}>Apri il diario della casa</button>}
              </section>
            )}
          </div>
        )}
      </Finestra>

      {regolaAllarme && regole && (
        <Finestra titolo="Allarme" sotto="Tocca i sensori da controllare" chiudi={() => setRegolaAllarme(false)}>
          <div className="pila">
            <div className="riquadri">{sensori(casa).map((x) => <Riquadro key={x.id} Icona={ICONE[x.tipo]} nome={x.nome} scelto={a.sensori.includes(x.id)} tocca={() => metti({ sensori: gira(a.sensori, x.id, !a.sensori.includes(x.id)) })} />)}</div>
            <div className="elenco">
              {casa.dispositivi.filter((x) => x.tipo === 'sirena').map((x) => <Levetta key={x.id} nome={`Suona la sirena ${x.nome}`} acceso={a.sirene.includes(x.id)} cambia={(si) => metti({ sirene: gira(a.sirene, x.id, si) })} />)}
              <Scelta nome="Tempo per uscire" valore={a.uscita} voci={RITARDI.map((n) => [n, n ? `${n} s` : 'Nessuno'])} cambia={(v) => metti({ uscita: +v })} />
              <Scelta nome="Tempo per disinserire" valore={a.ingresso} voci={RITARDI.map((n) => [n, n ? `${n} s` : 'Nessuno'])} cambia={(v) => metti({ ingresso: +v })} />
            </div>
            <button className="btn" disabled={aspetta || !motore?.chiave} onClick={() => fai(async () => { await attivaAvvisi(motore.chiave); mostra({ testo: 'Avvisi attivi su questo dispositivo' }) })}><BellRing className="ico" aria-hidden /> Ricevi avvisi qui</button>
            <button className="btn pieno" onClick={() => setRegolaAllarme(false)}>Fatto</button>
          </div>
        </Finestra>
      )}

      {widget && <Widget mostra={mostra} chiudi={() => setWidget(false)} />}

      {bozza && (
        <Finestra titolo={['Quando?', 'Cosa succede?', 'Riepilogo'][bozza.passo - 1]} sotto={bozza.passo < 3 ? `Passo ${bozza.passo} di 3` : null} chiudi={() => setBozza(null)}>
          <Passi casa={casa} scena={bozza.scena} passo={bozza.passo} cambia={(scena, passo = bozza.passo) => setBozza({ scena, passo })}
            salva={async (s) => { if (await metteScena(s)) { setBozza(null); mostra({ testo: `${s.nome}: salvata` }) } }}
            elimina={regole.scene.some((y) => y.id === bozza.scena.id) ? async () => { if (await salva({ ...regole, scene: regole.scene.filter((y) => y.id !== bozza.scena.id) })) setBozza(null) } : null} />
        </Finestra>
      )}
    </>
  )
}

function Passi({ casa, scena: s, passo, cambia, salva, elimina }) {
  const [sicuro, setSicuro] = useState(false)
  const rif = useRef()
  useEffect(() => { rif.current.closest('.foglio-corpo').scrollTop = 0 }, [passo])
  const q = s.quando
  const quando = (quando) => cambia({ ...s, quando, ...(quando.tipo === 'tasto' && { solo: undefined }), ...(quando.tipo !== 'sensore' && { fascia: undefined }) })
  const f = s.fascia
  const fascia = (cosa) => cambia({ ...s, fascia: cosa && { dalle: '22:00', alle: '06:00', giorni: [1, 2, 3, 4, 5, 6, 7], ...f, ...cosa } })
  const porte = sensori(casa).filter((x) => x.tipo === 'sensore'), passaggi = sensori(casa).filter((x) => x.tipo === 'movimento')
  const scelto = q?.tipo === 'sensore' ? casa.dispositivi.find((x) => x.id === q.id)?.tipo : q?.tipo
  const lista = scelto === 'sensore' ? porte : scelto === 'movimento' ? passaggi : []
  const prontoQuando = q && (q.tipo !== 'orario' || (q.ora && q.giorni.length))

  const chiaveDi = (a) => (a.tipo === 'notifica' ? 'notifica' : a.tipo === 'allarme' ? (a.inserito ? 'inserisci' : 'disinserisci') : a.id)
  const messa = (k) => s.azioni.some((a) => chiaveDi(a) === k)
  const tocca = (k) => cambia({ ...s, azioni: messa(k) ? s.azioni.filter((a) => chiaveDi(a) !== k) : [...s.azioni.filter((a) => !(a.tipo === 'allarme' && /inserisci/.test(k))), azioneNuova(k, casa)] })
  const azione = (i, a) => cambia({ ...s, azioni: s.azioni.map((y, n) => (n === i ? a : y)) })
  const nome = s.nome.trim() || nomeAuto(s, casa)

  return (
    <div className="pila" ref={rif}>
      {passo === 1 && <>
        <div className="riquadri">
          {porte.length > 0 && <Riquadro Icona={DoorOpen} nome="Apro una porta" scelto={scelto === 'sensore'} tocca={() => quando({ tipo: 'sensore', id: porte[0].id })} />}
          {passaggi.length > 0 && <Riquadro Icona={PersonStanding} nome="C'è movimento" scelto={scelto === 'movimento'} tocca={() => quando({ tipo: 'sensore', id: passaggi[0].id })} />}
          <Riquadro Icona={Clock} nome="A un orario" scelto={scelto === 'orario'} tocca={() => quando({ tipo: 'orario', ora: '08:00', giorni: [1, 2, 3, 4, 5, 6, 7] })} />
          <Riquadro Icona={Hand} nome="Quando tocco ▶" scelto={scelto === 'tasto'} tocca={() => quando({ tipo: 'tasto' })} />
        </div>
        {lista.length > 1 && <>
          <div className="sez"><h2>Quale?</h2></div>
          <div className="riquadri">{lista.map((x) => <Riquadro key={x.id} Icona={ICONE[x.tipo]} nome={x.nome} scelto={q.id === x.id} tocca={() => quando({ tipo: 'sensore', id: x.id })} />)}</div>
        </>}
        {q?.tipo === 'orario' && (
          <div className="elenco">
            <label><span>Ora</span><input type="time" value={q.ora} onChange={(e) => quando({ ...q, ora: e.target.value })} /></label>
            <Giorni scelti={q.giorni} cambia={(giorni) => quando({ ...q, giorni })} />
          </div>
        )}
        <button className="btn pieno" disabled={!prontoQuando} onClick={() => cambia(s, s.azioni.length ? 3 : 2)}>Avanti</button>
      </>}

      {passo === 2 && <>
        <p className="vuoto centro">{fraseQuando(q, casa)}… tocca tutto quello che deve succedere</p>
        <div className="riquadri">
          {comandati(casa).map((x) => <Riquadro key={x.id} Icona={ICONE[x.tipo]} nome={x.nome} scelto={messa(x.id)} tocca={() => tocca(x.id)} />)}
          <Riquadro Icona={BellRing} nome="Avvisami" scelto={messa('notifica')} tocca={() => tocca('notifica')} />
          <Riquadro Icona={ShieldCheck} nome="Inserisci allarme" scelto={messa('inserisci')} tocca={() => tocca('inserisci')} />
          <Riquadro Icona={ShieldOff} nome="Spegni allarme" scelto={messa('disinserisci')} tocca={() => tocca('disinserisci')} />
        </div>
        {s.azioni.map((a, i) => <Come key={chiaveDi(a)} a={a} casa={casa} cambia={(n) => azione(i, n)} />)}
        <button className="btn pieno" disabled={!s.azioni.length} onClick={() => cambia(s, 3)}>Avanti</button>
        <button className="btn" onClick={() => cambia(s, 1)}>Indietro</button>
      </>}

      {passo === 3 && <>
        <div className="elenco">
          <button className="riga idea" onClick={() => cambia(s, 1)}><span><small>Quando</small><b>{fraseQuando(q, casa)}</b></span><ChevronRight className="ico freccia" aria-hidden /></button>
          <button className="riga idea" onClick={() => cambia(s, 2)}><span><small>Succede</small><b>{fraseAzioni(s.azioni, casa) || 'Scegli cosa'}</b></span><ChevronRight className="ico freccia" aria-hidden /></button>
        </div>
        {q.tipo !== 'tasto' && <Segmenti etichetta="Quando vale" scelta={s.solo ?? ''} cambia={(v) => cambia({ ...s, solo: v || undefined })} voci={[['', 'Sempre'], ['inserito', 'Se allarme on'], ['spento', 'Se allarme off']]} />}
        {q.tipo === 'sensore' && <>
          <Segmenti etichetta="In quali orari" scelta={!f ? '' : f.tranne ? 'tranne' : 'solo'} cambia={(v) => fascia(v ? { tranne: v === 'tranne' } : undefined)} voci={[['', 'Ogni ora'], ['solo', 'Solo tra'], ['tranne', 'Tranne tra']]} />
          {f && <div className="elenco">
            <label><span>Dalle</span><input type="time" value={f.dalle} onChange={(e) => fascia({ dalle: e.target.value })} /></label>
            <label><span>Alle</span><input type="time" value={f.alle} onChange={(e) => fascia({ alle: e.target.value })} /></label>
            <Giorni scelti={f.giorni} cambia={(giorni) => fascia({ giorni })} />
          </div>}
        </>}
        <label className="campo"><small>Nome</small><input maxLength={30} placeholder={nomeAuto(s, casa)} value={s.nome} onChange={(e) => cambia({ ...s, nome: e.target.value })} /></label>
        <button className="btn pieno" disabled={!!manca({ ...s, nome })} onClick={() => salva({ ...s, nome })}>Salva scena</button>
        {elimina && <button className="btn rosso" onClick={() => (sicuro ? elimina() : setSicuro(true))}>{sicuro ? 'Tocca ancora per eliminare' : 'Elimina scena'}</button>}
      </>}
    </div>
  )
}

// come deve farlo: solo per le cose che hanno una scelta
function Come({ a, casa, cambia }) {
  const x = casa.dispositivi.find((d) => d.id === a.id)
  const patch = (p) => cambia({ ...a, patch: { ...a.patch, ...p } })
  if (a.tipo === 'notifica') return <div className="elenco"><label><span>Messaggio</span><input type="text" maxLength={80} placeholder="Facoltativo" value={a.testo} onChange={(e) => cambia({ ...a, testo: e.target.value })} /></label></div>
  if (a.tipo !== 'dispositivo' || !x) return null
  return (
    <div className="elenco">
      <div className="riga"><b>{x.nome}</b></div>
      {x.tipo === 'tapparella'
        ? <Scelta nome="Posizione" valore={a.patch.pos} voci={[[0, 'Chiudi'], [25, '25%'], [50, 'Metà'], [75, '75%'], [100, 'Apri']]} cambia={(v) => patch({ pos: +v })} />
        : <Scelta nome="Fai" valore={a.patch.on ? 1 : 0} voci={[[1, 'Accendi'], [0, 'Spegni']]} cambia={(v) => patch({ on: v === '1' })} />}
      {a.patch.on && x.tipo === 'luce' && x.tuya && x.stato.lum != null && <Scelta nome="Luminosità" valore={a.patch.lum ?? ''} voci={[['', 'Com\'è'], ...[10, 25, 50, 75, 100].map((n) => [n, `${n}%`])]} cambia={(v) => patch({ lum: v ? +v : undefined })} />}
      {a.patch.on && x.tipo === 'clima' && <>
        <Scelta nome="Gradi" valore={a.patch.target} voci={Array.from({ length: 15 }, (_, i) => [16 + i, `${16 + i}°`])} cambia={(v) => patch({ target: +v })} />
        <Scelta nome="Modalità" valore={a.patch.modo} voci={['Caldo', 'Freddo', 'Auto', 'Secco', 'Aria'].map((m) => [m, m])} cambia={(modo) => patch({ modo })} />
      </>}
    </div>
  )
}
