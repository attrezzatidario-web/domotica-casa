import { useEffect, useRef, useState } from 'react'
import { BatteryLow, BellOff, BellRing, CircleCheck, Clock, DoorOpen, PlugZap, ShieldAlert, ShieldCheck, ShieldOff, Unplug, WifiOff } from 'lucide-react'
import { leggiDiario } from '../lib/diario.js'
import { leggiRegole, salvaRegole, ultimeRegole } from '../lib/scene.js'
import { Finestra, Segmenti } from './Base.jsx'
import { ICONE } from './Dispositivo.jsx'

const GRUPPI = { tutto: null, porte: ['sensore', 'movimento'], luci: ['luce', 'presa', 'tapparella', 'clima', 'tv', 'lavatrice', 'scena', 'vacanza'], allarme: ['allarme', 'sirena', 'guasto', 'ritorno', 'rete'] }
const ALTRE = { scena: Clock, vacanza: Clock, rete: WifiOff, guasto: Unplug, ritorno: PlugZap }
const iconaDi = ({ tipo, testo }) => (tipo === 'allarme' ? (testo === 'Inserito' ? ShieldCheck : testo === 'Disinserito' ? ShieldOff : ShieldAlert) : tipo === 'sensore' && testo === 'Aperta' ? DoorOpen : ALTRE[tipo] ?? ICONE[tipo] ?? Clock)
const tinta = ({ tipo, testo }) => (tipo === 'guasto' || (tipo === 'allarme' && !/inserito$/i.test(testo)) || (tipo === 'sensore' && testo === 'Aperta') || testo === 'Suona' ? 'rosso' : tipo === 'sensore' || tipo === 'ritorno' ? 'verde' : /^Acces|^Accendo/.test(testo) ? 'giallo' : '')
const ora = (t) => new Date(t).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })
function giorno(t) {
  const d = new Date(t), oggi = new Date(), ieri = new Date(oggi - 864e5)
  return d.toDateString() === oggi.toDateString() ? 'Oggi' : d.toDateString() === ieri.toDateString() ? 'Ieri' : d.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })
}
const daQuando = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 90 ? `da ${m} minuti` : m < 2880 ? `da ${Math.round(m / 60)} ore` : `da ${Math.round(m / 1440)} giorni` }

// Linea del tempo di casa, con in cima cio' che non risponde.
export default function Diario({ guasti, mostra, chiudi }) {
  const [gruppo, setGruppo] = useState('tutto')
  const [lista, setLista] = useState(null)
  const [finito, setFinito] = useState(false)
  const [errore, setErrore] = useState('')
  const [zitti, setZitti] = useState(ultimeRegole?.zitti ?? [])
  const scelto = useRef(gruppo)
  scelto.current = gruppo
  const leggi = async (prima) => {
    const g = gruppo
    try {
      const d = await leggiDiario({ prima, tipi: GRUPPI[g] })
      if (scelto.current !== g) return
      setLista((l) => (prima ? [...(l ?? []), ...d] : d)); setFinito(d.length < 60); setErrore('')
    } catch (e) { setErrore(e.message) }
  }
  useEffect(() => { setLista(null); leggi() }, [gruppo])
  useEffect(() => { leggiRegole().then((r) => setZitti(r.zitti ?? []), () => {}) }, [])
  const avvisi = async (id, si) => {
    const prima = zitti, nuovi = si ? zitti.filter((z) => z !== id) : [...zitti, id]
    setZitti(nuovi)
    try { await salvaRegole({ ...(await leggiRegole()), zitti: nuovi }) } catch (e) { setZitti(prima); mostra({ testo: e.message }) }
  }
  const giorni = []
  for (const e of lista ?? []) { const g = giorno(e.t); giorni.at(-1)?.g === g ? giorni.at(-1).voci.push(e) : giorni.push({ g, voci: [e] }) }
  return (
    <Finestra titolo="Diario" larga chiudi={chiudi}>
      <div className="pila">
        {guasti?.length === 0 && <p className="tutto-ok"><CircleCheck className="ico" aria-hidden />Tutti gli apparecchi rispondono</p>}
        {guasti?.length > 0 && <section>
          <div className="sez"><h2>Da controllare</h2></div>
          <div className="elenco">{guasti.map(({ x, tipo, dal, quanto }) => {
            const suona = !zitti.includes(x.id), Icona = tipo === 'batteria' ? BatteryLow : Unplug
            return (
              <div key={x.id + tipo} className="guasto"><Icona className="ico" aria-hidden />
                <span><b>{x.nome}</b><small>{tipo === 'batteria' ? `Batteria al ${quanto}%` : `Non risponde ${daQuando(dal)}`}</small></span>
                <button className="tondo piccolo" aria-label={suona ? `Non avvisarmi più per ${x.nome}` : `Avvisami di nuovo per ${x.nome}`} aria-pressed={!suona} onClick={() => avvisi(x.id, !suona)}>{suona ? <BellRing className="ico" aria-hidden /> : <BellOff className="ico" aria-hidden />}</button>
              </div>
            )
          })}</div>
        </section>}
        <Segmenti etichetta="Cosa mostrare" voci={[['tutto', 'Tutto'], ['porte', 'Porte'], ['luci', 'Comandi'], ['allarme', 'Allarme']]} scelta={gruppo} cambia={setGruppo} />
        {errore && <p className="errore centro" role="alert">{errore}</p>}
        {!lista && !errore && <p className="vuoto centro">Leggo…</p>}
        {lista?.length === 0 && <p className="vuoto centro">Ancora nulla. Da adesso segno quello che succede in casa.</p>}
        {giorni.map(({ g, voci }) => (
          <section key={g}>
            <div className="sez"><h2>{g[0].toUpperCase() + g.slice(1)}</h2></div>
            <ol className="tempo">{voci.map((e) => {
              const Icona = iconaDi(e)
              return <li key={e.id}><time dateTime={e.t}>{ora(e.t)}</time><i className={tinta(e)}><Icona className="ico" aria-hidden /></i><span><b>{e.nome}</b><small>{e.testo.replace(/^Allarme s/, 'S')}{e.chi ? ` · da ${e.chi}` : ''}</small></span></li>
            })}</ol>
          </section>
        ))}
        {lista?.length > 0 && !finito && <button className="btn" onClick={() => leggi(lista.at(-1).t)}>Mostra prima</button>}
      </div>
    </Finestra>
  )
}
