import { useEffect, useState } from 'react'
import { ChevronRight, Play, Plus, X } from 'lucide-react'
import { attivaAvvisi, azioneNuova, comandati, eseguiScena, faseAllarme, GIORNI, inserisciAllarme, leggiRegole, manca, quandoScatta, salvaRegole, sensori } from '../lib/scene.js'
import { Finestra } from './Base.jsx'

const RITARDI = [0, 10, 20, 30, 45, 60]
const ora = (t) => new Date(t).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

const Levetta = ({ nome, acceso, cambia }) => (
  <label><span>{nome}</span><input type="checkbox" role="switch" className="levetta" checked={acceso} onChange={(e) => cambia(e.target.checked)} /></label>
)
const Scelta = ({ nome, valore, voci, cambia }) => (
  <label><span>{nome}</span><select value={valore} onChange={(e) => cambia(e.target.value)}>{voci.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
)

export default function Scene({ casa, motore, rileggi, mostra, chiudi }) {
  const [regole, setRegole] = useState(null)
  const [bozza, setBozza] = useState(null)
  const [aspetta, setAspetta] = useState(false)
  const [, batti] = useState(0)
  const guai = (e) => mostra({ testo: e.message })
  useEffect(() => { leggiRegole().then(setRegole, guai) }, [])
  // il conto alla rovescia scorre; alla fine si chiede al server com'e' andata
  const fase = faseAllarme(motore?.allarme)
  useEffect(() => {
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
  const nuova = () => setBozza({ id: Date.now().toString(36), nome: '', attiva: true, quando: { tipo: 'tasto' }, azioni: [] })
  const avvia = (s) => fai(async () => {
    const { falliti } = await eseguiScena(s.id)
    mostra({ testo: falliti.length ? falliti.join('; ') : `${s.nome}: fatto` })
    rileggi()
  })

  return (
    <>
      <Finestra titolo="Scene e allarme" larga nascosta={!!bozza} chiudi={chiudi}>
        {!regole ? <p className="vuoto centro">Un momento…</p> : (
          <div className="pila">
            <section className="pila">
              <p className={`grande ${fase.urgente ? 'allerta' : ''}`} aria-live="polite">{fase.testo}</p>
              <button className={`btn pieno ${fase.acceso ? 'rosso' : ''}`} disabled={aspetta || (!fase.acceso && !a.sensori.length)}
                onClick={() => fai(async () => { await inserisciAllarme(!fase.acceso); await rileggi() })}>
                {fase.acceso ? 'Disinserisci' : 'Inserisci allarme'}
              </button>
              {!a.sensori.length && <p className="vuoto centro">Scegli qui sotto quali sensori sorvegliare.</p>}
            </section>

            <section>
              <div className="sez"><h2>Scene</h2></div>
              <div className="elenco">
                {regole.scene.map((s) => (
                  <div key={s.id} className="riga scena-riga">
                    <button className="scena-testo" onClick={() => setBozza(s)}><b>{s.nome}</b><small>{quandoScatta(s.quando, casa)}{s.attiva ? '' : ' · spenta'}</small></button>
                    <button className="tondo piccolo" aria-label={`Avvia ${s.nome}`} disabled={aspetta} onClick={() => avvia(s)}><Play className="ico" aria-hidden /></button>
                    <ChevronRight className="ico freccia" aria-hidden />
                  </div>
                ))}
                <button className="riga piu" onClick={nuova}><Plus className="ico" aria-hidden /><b>Nuova scena</b></button>
              </div>
            </section>

            <section>
              <div className="sez"><h2>Sensori dell'allarme</h2></div>
              <div className="elenco">{sensori(casa).map((x) => <Levetta key={x.id} nome={x.nome} acceso={a.sensori.includes(x.id)} cambia={(si) => metti({ sensori: gira(a.sensori, x.id, si) })} />)}</div>
            </section>
            <section>
              <div className="sez"><h2>Quando scatta</h2></div>
              <div className="elenco">
                {casa.dispositivi.filter((x) => x.tipo === 'sirena').map((x) => <Levetta key={x.id} nome={`Suona: ${x.nome}`} acceso={a.sirene.includes(x.id)} cambia={(si) => metti({ sirene: gira(a.sirene, x.id, si) })} />)}
                <Scelta nome="Tempo per uscire" valore={a.uscita} voci={RITARDI.map((n) => [n, n ? `${n} s` : 'Nessuno'])} cambia={(v) => metti({ uscita: +v })} />
                <Scelta nome="Tempo per disinserire" valore={a.ingresso} voci={RITARDI.map((n) => [n, n ? `${n} s` : 'Nessuno'])} cambia={(v) => metti({ ingresso: +v })} />
              </div>
            </section>

            <button className="btn" disabled={aspetta || !motore?.chiave} onClick={() => fai(async () => { await attivaAvvisi(motore.chiave); mostra({ testo: 'Avvisi attivi su questo dispositivo' }) })}>Attiva gli avvisi su questo dispositivo</button>

            {motore?.diario?.length > 0 && (
              <section>
                <div className="sez"><h2>Ultimi eventi</h2></div>
                <div className="elenco">{motore.diario.slice(0, 8).map((d, i) => <div key={i} className="riga evento"><span>{d.testo}</span><small>{ora(d.t)}</small></div>)}</div>
              </section>
            )}
          </div>
        )}
      </Finestra>
      {bozza && (
        <Finestra titolo={bozza.nome || 'Nuova scena'} chiudi={() => setBozza(null)}>
          <Editor casa={casa} inizio={bozza}
            salva={async (s) => { const c = regole.scene.some((y) => y.id === s.id); if (await salva({ ...regole, scene: c ? regole.scene.map((y) => (y.id === s.id ? s : y)) : [...regole.scene, s] })) setBozza(null) }}
            elimina={regole.scene.some((y) => y.id === bozza.id) ? async () => { if (await salva({ ...regole, scene: regole.scene.filter((y) => y.id !== bozza.id) })) setBozza(null) } : null} />
        </Finestra>
      )}
    </>
  )
}

function Editor({ casa, inizio, salva, elimina }) {
  const [s, setS] = useState(inizio)
  const [sicuro, setSicuro] = useState(false)
  const q = s.quando
  const su = (cosa) => setS({ ...s, ...cosa })
  const cambiaQuando = (v) => su({ quando: v === 'tasto' ? { tipo: 'tasto' } : v === 'orario' ? { tipo: 'orario', ora: '08:00', giorni: [1, 2, 3, 4, 5, 6, 7] } : { tipo: 'sensore', id: v } })
  const azione = (i, a) => su({ azioni: s.azioni.map((y, n) => (n === i ? a : y)) })
  const errore = manca(s)
  return (
    <div className="pila">
      <label className="campo"><small>Nome</small><input maxLength={30} value={s.nome} onChange={(e) => su({ nome: e.target.value })} /></label>
      <div className="elenco">
        <Scelta nome="Parte" valore={q.tipo === 'sensore' ? q.id : q.tipo} cambia={cambiaQuando}
          voci={[['tasto', 'Quando la avvio io'], ['orario', 'A un orario'], ...sensori(casa).map((x) => [x.id, x.tipo === 'movimento' ? `Movimento: ${x.nome}` : `Si apre: ${x.nome}`])]} />
        {q.tipo === 'orario' && <>
          <label><span>Ora</span><input type="time" value={q.ora} onChange={(e) => su({ quando: { ...q, ora: e.target.value } })} /></label>
          <div className="giorni" role="group" aria-label="Giorni">
            {GIORNI.map((g, i) => <button key={i} aria-pressed={q.giorni.includes(i + 1)} onClick={() => su({ quando: { ...q, giorni: q.giorni.includes(i + 1) ? q.giorni.filter((n) => n !== i + 1) : [...q.giorni, i + 1].sort() } })}>{g}</button>)}
          </div>
        </>}
        {q.tipo !== 'tasto' && <Scelta nome="Solo se" valore={s.solo ?? ''} voci={[['', 'Sempre'], ['inserito', 'Allarme inserito'], ['spento', 'Allarme disinserito']]} cambia={(v) => su({ solo: v || undefined })} />}
        <Levetta nome="Attiva" acceso={s.attiva} cambia={(attiva) => su({ attiva })} />
      </div>

      <div className="sez"><h2>Cosa fa</h2></div>
      {s.azioni.map((a, i) => <Azione key={i} a={a} casa={casa} cambia={(n) => azione(i, n)} togli={() => su({ azioni: s.azioni.filter((_, n) => n !== i) })} />)}
      <label className="campo"><small>Aggiungi</small>
        <select value="" onChange={(e) => su({ azioni: [...s.azioni, azioneNuova(e.target.value, casa)] })}>
          <option value="" disabled>Scegli cosa deve fare…</option>
          {comandati(casa).map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
          <option value="notifica">Avviso sul telefono</option>
          <option value="inserisci">Inserisci l'allarme</option>
          <option value="disinserisci">Disinserisci l'allarme</option>
        </select>
      </label>
      {errore && <p className="vuoto centro">{errore}</p>}
      <button className="btn pieno" disabled={!!errore} onClick={() => salva({ ...s, nome: s.nome.trim() })}>Salva</button>
      {elimina && <button className="btn rosso" onClick={() => (sicuro ? elimina() : setSicuro(true))}>{sicuro ? 'Tocca ancora per eliminare' : 'Elimina scena'}</button>}
    </div>
  )
}

function Azione({ a, casa, cambia, togli }) {
  const x = casa.dispositivi.find((d) => d.id === a.id)
  const nome = a.tipo === 'notifica' ? 'Avviso sul telefono' : a.tipo === 'allarme' ? (a.inserito ? 'Inserisci l\'allarme' : 'Disinserisci l\'allarme') : x?.nome ?? 'Dispositivo tolto'
  const patch = (p) => cambia({ ...a, patch: { ...a.patch, ...p } })
  return (
    <div className="elenco">
      <div className="riga"><b>{nome}</b><button className="tondo piccolo" aria-label={`Togli ${nome}`} onClick={togli}><X className="ico" aria-hidden /></button></div>
      {a.tipo === 'notifica' && <label><span>Testo</span><input type="text" maxLength={80} placeholder="Il nome della scena" value={a.testo} onChange={(e) => cambia({ ...a, testo: e.target.value })} /></label>}
      {a.tipo === 'sirena' && <div><span>Suona come impostata</span></div>}
      {a.tipo === 'dispositivo' && x?.tipo === 'tapparella' && <Scelta nome="Posizione" valore={a.patch.pos} voci={[[0, 'Chiudi'], [25, '25%'], [50, 'Metà'], [75, '75%'], [100, 'Apri']]} cambia={(v) => patch({ pos: +v })} />}
      {a.tipo === 'dispositivo' && x && x.tipo !== 'tapparella' && <Scelta nome="Fai" valore={a.patch.on ? 1 : 0} voci={[[1, 'Accendi'], [0, 'Spegni']]} cambia={(v) => patch({ on: v === '1' })} />}
      {a.tipo === 'dispositivo' && a.patch.on && x?.tipo === 'luce' && x.tuya && x.stato.lum != null && <Scelta nome="Luminosità" valore={a.patch.lum ?? ''} voci={[['', 'Com\'è'], ...[10, 25, 50, 75, 100].map((n) => [n, `${n}%`])]} cambia={(v) => patch({ lum: v ? +v : undefined })} />}
      {a.tipo === 'dispositivo' && a.patch.on && x?.tipo === 'clima' && <>
        <Scelta nome="Gradi" valore={a.patch.target} voci={Array.from({ length: 15 }, (_, i) => [16 + i, `${16 + i}°`])} cambia={(v) => patch({ target: +v })} />
        <Scelta nome="Modalità" valore={a.patch.modo} voci={['Caldo', 'Freddo', 'Auto', 'Secco', 'Aria'].map((m) => [m, m])} cambia={(modo) => patch({ modo })} />
      </>}
    </div>
  )
}
