import { useEffect, useRef, useState } from 'react'
import { ChevronRight, FilePlus2 } from 'lucide-react'
import { analisi, divisa, giorniFra, ordinate, perKwh } from '../../supabase/functions/bollette/conti.js'
import { leggiBolletta, leggiConsumi } from '../lib/bollette.js'
import { euro, kwh } from '../lib/casa.js'
import { Finestra, Segmenti } from './Base.jsx'

const d = (s) => new Date(s + 'T12:00:00')
const giorno = (s, piu) => d(s).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', ...piu })
const mese = (m) => d(m + '-01').toLocaleDateString('it-IT', { month: 'short' }).replace('.', '')
const periodo = (b) => { const a = d(b.dal).toLocaleDateString('it-IT', { month: 'long' }), z = d(b.al).toLocaleDateString('it-IT', { month: 'long', year: 'numeric' }); const t = z.startsWith(a) ? z : `${a} - ${z}`; return t[0].toUpperCase() + t.slice(1) }
const Riga = ({ nome, sotto, children }) => <div><span>{nome}{sotto && <small>{sotto}</small>}</span><span>{children}</span></div>

// Barre verticali: valore sopra, nome sotto. Chiare se il periodo non e' intero.
function Barre({ voci, testo, etichetta }) {
  const max = Math.max(...voci.map((v) => v.v), 1e-9)
  return (
    <figure className="barre" role="img" aria-label={`${etichetta}: ${voci.map((v) => `${v.nome} ${testo(v.v)}`).join(', ')}`}>
      {voci.map((v, i) => <div key={v.id ?? i} className={v.chiara ? 'chiara' : ''}><small>{v.muta ? '' : testo(v.v)}</small><span><i style={{ transform: `scaleY(${Math.max(0.015, v.v / max)})` }} /></span><small>{v.nome}</small></div>)}
    </figure>
  )
}

function Dettaglio({ b, togli }) {
  const [sicuro, setSicuro] = useState(false)
  const g = giorniFra(b.dal, b.al), x = divisa(b)
  return (
    <div className="pila">
      <div className="lav-stato"><p className="grande">{euro(b.pagare)}</p><p className="vuoto centro">dal {giorno(b.dal)} al {giorno(b.al, { year: 'numeric' })} · {g} giorni</p></div>
      {!b.torna && <p className="errore centro">I conti di questa bolletta non tornano del tutto: controllala col PDF.</p>}
      <div className="elenco">
        <Riga nome="Consumo">{kwh(b.kwh)}</Riga>
        <Riga nome="Un kWh costa" sotto="tasse comprese">{perKwh(b)?.toLocaleString('it-IT', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} €</Riga>
        <Riga nome="Costo al giorno">{euro((x.consumo + x.fissa) / g)}</Riga>
      </div>
      <div className="elenco">
        <Riga nome="Energia">{euro(b.energia)}</Riga>
        <Riga nome="Rete e contatore">{euro(b.rete)}</Riga>
        <Riga nome="Oneri di sistema">{euro(b.oneri)}</Riga>
        {b.extra.map((e, i) => <Riga key={i} nome={e.nome || 'Altro'} sotto="una volta sola">{euro(e.importo)}</Riga>)}
        <Riga nome="IVA">{euro(b.iva)}</Riga>
        {b.canone > 0 && <Riga nome="Canone TV">{euro(b.canone)}</Riga>}
        <Riga nome={<b>Da pagare</b>}><b>{euro(b.pagare)}</b></Riga>
      </div>
      <button className="btn rosso" onClick={() => (sicuro ? togli() : setSicuro(true))}>{sicuro ? 'Tocca ancora per eliminare' : 'Elimina questa bolletta'}</button>
    </div>
  )
}

export default function Bollette({ energia, contatore, salva, mostra, chiudi }) {
  const [vista, setVista] = useState('kwh')
  const [aperta, setAperta] = useState(null)
  const [nuova, setNuova] = useState(null) // letta dal PDF, da confermare
  const [stato, setStato] = useState('') // '' | 'legge' | messaggio di errore
  const [consumi, setConsumi] = useState(null)
  const scegli = useRef()
  const id = contatore?.id
  useEffect(() => { if (id) leggiConsumi(id).then(setConsumi, () => setConsumi([])) }, [id])
  const a = analisi(energia, Date.now()), lista = ordinate(energia), s = contatore?.stato, prezzo = a?.prezzo ?? energia?.prezzo
  const fissa = a && a.divisa.fissa / (a.divisa.fissa + a.divisa.consumo)

  const carica = async (e) => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    setStato('legge')
    try { setNuova(await leggiBolletta(file)); setStato('') } catch (q) { setStato(q.message) }
  }
  const metti = (bollette) => { const u = ordinate({ bollette })[0]; salva({ ...energia, bollette, ...(u && { prezzo: perKwh(u) ?? energia?.prezzo }) }) }
  const conferma = () => { metti([...lista.filter((b) => b.id !== nuova.id), nuova]); setNuova(null); mostra({ testo: 'Bolletta aggiunta' }) }

  if (nuova) return (
    <Finestra key="nuova" titolo="È giusta?" sotto="Letta dal PDF, che non viene conservato" larga chiudi={() => setNuova(null)}>
      <div className="pila">
        <div className="lav-stato"><p className="grande">{euro(nuova.pagare)}</p><p className="vuoto centro">dal {giorno(nuova.dal)} al {giorno(nuova.al, { year: 'numeric' })}</p></div>
        {!nuova.torna && <p className="errore centro">Le voci non tornano col totale: confrontala bene col PDF.</p>}
        <div className="elenco">
          {nuova.mesi.map((m) => <Riga key={m.mese} nome={d(m.mese + '-01').toLocaleDateString('it-IT', { month: 'long', year: 'numeric' })}>{kwh(m.kwh)}</Riga>)}
          <Riga nome="Un kWh costa">{perKwh(nuova)?.toLocaleString('it-IT', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} €</Riga>
          {nuova.canone > 0 && <Riga nome="Canone TV compreso">{euro(nuova.canone)}</Riga>}
        </div>
        {lista.some((b) => b.id === nuova.id) && <p className="vuoto centro">C’è già una bolletta di questo periodo: verrà sostituita.</p>}
        <button className="btn pieno" onClick={conferma}>Aggiungi</button>
        <button className="btn" onClick={() => setNuova(null)}>Annulla</button>
      </div>
    </Finestra>
  )
  if (aperta) return <Finestra key="una" titolo={periodo(aperta)} sotto={aperta.fornitore} larga chiudi={() => setAperta(null)}><Dettaglio b={aperta} togli={() => { metti(lista.filter((b) => b.id !== aperta.id)); setAperta(null) }} /></Finestra>

  return (
    <Finestra titolo="Bollette" sotto="Corrente elettrica" larga chiudi={chiudi}>
      <div className="pila">
        {a ? <>
          <div className="lav-stato">
            <p className="grande">{a.passati ? `circa ${Math.round(a.finora)} €` : euro(a.ultima.pagare)}</p>
            <p className="vuoto centro">{a.passati ? `Spesa stimata dal ${giorno(a.daQuando)} a oggi, non ancora in bolletta` : `Ultima bolletta, fino al ${giorno(a.ultima.al)}`}</p>
          </div>

          <section>
            <div className="sez"><h2>Oggi</h2></div>
            <div className="elenco">
              {s?.oggi != null && <Riga nome="Lavatrice" sotto="misurata davvero">{euro(s.oggi * prezzo)}<small>{kwh(s.oggi)}</small></Riga>}
              <Riga nome="Tutta la casa" sotto="un giorno normale, stimato">{euro(a.giorno.totale)}<small>circa {kwh(a.giorno.kwh)}</small></Riga>
            </div>
          </section>

          <section>
            <div className="sez"><h2>Mese per mese</h2></div>
            <div className="carta-barre">
              <Segmenti etichetta="Cosa mostrare" voci={[['kwh', 'Consumo'], ['euro', 'Euro']]} scelta={vista} cambia={setVista} />
              <Barre etichetta={vista === 'kwh' ? 'kWh al mese' : 'Euro di consumo al mese'} testo={(n) => (vista === 'kwh' ? `${Math.round(n)}` : `${Math.round(n)} €`)} voci={a.mesi.slice(-12).map((m) => ({ id: m.mese, nome: mese(m.mese), v: m[vista], chiara: m.parziale }))} />
              <p className="vuoto centro">{vista === 'kwh' ? 'kWh di tutta la casa' : 'Solo il consumo, senza quote fisse'}{a.mesi.some((m) => m.parziale) ? '. In chiaro i mesi incompleti' : ''}</p>
            </div>
          </section>

          <section>
            <div className="sez"><h2>Dove vanno i soldi</h2></div>
            <div className="carta-barre">
              <div className="parti" role="img" aria-label={`Quote fisse ${Math.round(fissa * 100)}%, consumo ${Math.round((1 - fissa) * 100)}%`}><i style={{ flexGrow: 1 - fissa }} /><i style={{ flexGrow: fissa }} /></div>
              <div className="leggenda"><span><i />Quanto usi<b>{euro(a.divisa.consumo)}</b></span><span><i />Quote fisse<b>{euro(a.divisa.fissa)}</b></span></div>
              <p className="vuoto">Ultima bolletta, IVA compresa. Le quote fisse si pagano anche senza consumare: circa {euro(a.giorno.fissa)} al giorno.</p>
            </div>
          </section>
        </> : <p className="vuoto centro">Aggiungi una bolletta della luce in PDF: l’app calcola quanto spendi davvero.</p>}

        {consumi?.length > 1 && prezzo && <section>
          <div className="sez"><h2>Lavatrice, giorno per giorno</h2></div>
          <div className="carta-barre"><Barre etichetta="Spesa della lavatrice" testo={(n) => n.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} voci={consumi.slice(-7).map((c) => ({ id: c.giorno, nome: d(c.giorno).toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric' }), v: c.kwh * prezzo }))} /><p className="vuoto centro">Euro al giorno</p></div>
        </section>}

        {lista.length > 0 && <section>
          <div className="sez"><h2>Le tue bollette</h2></div>
          <div className="elenco">{lista.map((b) => <button key={b.id} className="voce-bolletta" onClick={() => setAperta(b)}><span>{periodo(b)}<small>{kwh(b.kwh)}{b.canone > 0 ? ' · canone TV compreso' : ''}</small></span><span>{euro(b.pagare)}</span><ChevronRight className="ico freccia" aria-hidden /></button>)}</div>
        </section>}

        <input ref={scegli} type="file" accept="application/pdf,.pdf" hidden onChange={carica} />
        {stato && stato !== 'legge' && <p className="errore centro" role="alert">{stato}</p>}
        <button className="btn pieno" disabled={stato === 'legge'} onClick={() => scegli.current.click()}>{stato === 'legge' ? 'Leggo la bolletta…' : <><FilePlus2 className="ico" aria-hidden /> Aggiungi una bolletta in PDF</>}</button>
        <p className="vuoto centro">Il PDF lo legge Claude e non viene conservato. Codice fiscale e POD non si salvano.</p>
      </div>
    </Finestra>
  )
}
