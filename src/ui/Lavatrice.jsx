import { useCallback, useEffect, useRef, useState } from 'react'
import { lavatrice, smartthings } from '../lib/server.js'
import { descrivi, euro, gradi, kwh, watt } from '../lib/casa.js'
import { lavora, minuti, nomeFase, nomeLivello, nomeProgramma } from '../../supabase/functions/smartthings/lavatrice.js'
import { Fuori } from './Dispositivo.jsx'

const ora = (t) => new Date(t).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })
const SCELTE = { noSpin: 'Senza centrifuga', rinseHold: 'Ferma con acqua' }
const TACCHE = { normal: 3, less: 1, empty: 0 }

// la macchina dice solo tre livelli: si mostrano tre tacche, non una percentuale inventata
function Livello({ nome, valore }) {
  const n = TACCHE[valore]
  return (
    <div className={`livello-vasca ${valore ?? 'ignoto'}`}>
      <b>{nome}</b>
      <span className="tacche" aria-hidden>{[1, 2, 3].map((i) => <i key={i} className={n >= i ? 'piena' : ''} />)}</span>
      <small>{nomeLivello(valore)}</small>
    </div>
  )
}

export default function Lavatrice({ x, consumo, prezzo }) {
  const [letto, setLetto] = useState(null)
  const [errore, setErrore] = useState('')
  const [attesa, setAttesa] = useState('')
  const [sicuro, setSicuro] = useState(false)
  const vivo = useRef(true)
  const leggi = useCallback(async (subito) => {
    try { const { dispositivi: [d] } = await lavatrice({ subito }); if (vivo.current && d) { setLetto({ id: d.codice, s: d.canali[0].lavatrice }); setErrore('') } }
    catch (e) { if (vivo.current) setErrore(e.message) }
  }, [])
  useEffect(() => {
    vivo.current = true
    leggi(true)
    const t = setInterval(() => !document.hidden && leggi(), 15000)
    return () => { vivo.current = false; clearInterval(t) }
  }, [leggi])

  const s = letto?.s ?? x.stato, va = lavora(s), m = minuti(s)
  const manda = async (comando, nome) => {
    setAttesa(nome); setSicuro(false); setErrore('')
    try { await smartthings({ azione: 'comando', id: letto.id, comando: { lavatrice: comando } }); await new Promise((r) => setTimeout(r, 3500)); await leggi(true) }
    catch (e) { if (vivo.current) setErrore(e.message) }
    if (vivo.current) setAttesa('')
  }
  const riga = (nome, valore) => valore != null && valore !== '' && <div><span>{nome}</span><span>{valore}</span></div>
  const spesa = (k) => (prezzo ? `${kwh(k)} · ${euro(k * prezzo)}` : kwh(k))
  const numero = (v) => (/^\d+$/.test(v ?? '') ? Number(v) : null)

  return (
    <div className="pila">
      <div className="lav-stato" aria-live="polite">
        <p className="grande">{va && s.macchina === 'running' && m != null ? `${m} min` : descrivi({ ...x, stato: s })}</p>
        {va && <p className="vuoto centro">{[nomeFase(s.fase), s.finisce && s.macchina === 'running' && `finisce alle ${ora(s.finisce)}`].filter(Boolean).join(' · ')}</p>}
        {va && s.progresso != null && <span className="lav-barra" role="progressbar" aria-label="Avanzamento" aria-valuenow={s.progresso} aria-valuemin={0} aria-valuemax={100}><i style={{ transform: `scaleX(${s.progresso / 100})` }} /></span>}
      </div>
      <div className="lav-vasche">
        <Livello nome="Detersivo" valore={s.detersivo} />
        <Livello nome={s.secondaTipo ?? 'Ammorbidente'} valore={s.seconda} />
      </div>
      {errore && <p className="errore centro" role="alert">{errore}</p>}
      {va ? (
        <div className="lav-tasti">
          {s.macchina === 'paused'
            ? <button className="btn pieno" disabled={!letto || !!attesa} onClick={() => manda('resume', 'riprendi')}>{attesa === 'riprendi' ? 'Attendi…' : 'Riprendi'}</button>
            : <button className="btn pieno" disabled={!letto || !!attesa} onClick={() => manda('pause', 'pausa')}>{attesa === 'pausa' ? 'Attendi…' : 'Pausa'}</button>}
          <button className="btn" disabled={!letto || !!attesa} onClick={() => (sicuro ? manda('cancel', 'ferma') : setSicuro(true))}>{attesa === 'ferma' ? 'Attendi…' : sicuro ? 'Conferma: annulla il ciclo' : 'Annulla ciclo'}</button>
        </div>
      ) : s.remoto && !s.fuori && s.macchina === 'ready' ? (
        <button className="btn pieno" disabled={!letto || !!attesa} onClick={() => (sicuro ? manda('start', 'avvia') : setSicuro(true))}>{attesa === 'avvia' ? 'Attendi…' : sicuro ? 'Bucato dentro e oblò chiuso? Avvia' : `Avvia ${nomeProgramma(s.programma) ?? ''}`}</button>
      ) : !s.fuori && s.macchina && <p className="vuoto centro">Per avviarla da qui attiva il controllo remoto sulla macchina.</p>}
      <div className="elenco">
        {riga('Programma', nomeProgramma(s.programma))}
        {riga('Temperatura', s.gradi === 'cold' ? 'Fredda' : numero(s.gradi) != null && gradi(numero(s.gradi)) || null)}
        {riga('Centrifuga', SCELTE[s.giri] ?? (numero(s.giri) != null ? `${s.giri} giri` : null))}
        {riga('Risciacqui', s.risciacqui)}
        {riga('Asciugatura', s.asciuga == null ? null : s.asciuga === 'none' ? 'No' : numero(s.asciuga) != null ? `${s.asciuga} min` : 'Normale')}
        {riga('Controllo remoto', s.macchina && (s.remoto ? 'Attivo' : 'Spento'))}
        {s.blocco && riga('Blocco bambini', 'Inserito')}
        {riga('Consumo adesso', consumo?.w != null ? watt(consumo.w) : null)}
        {riga('Energia oggi', consumo?.oggi != null ? spesa(consumo.oggi) : null)}
        {riga('Energia questo mese', consumo?.mese != null ? spesa(consumo.mese) : null)}
        {!consumo && riga('Energia usata finora', s.wh != null ? `${(s.wh / 1000).toLocaleString('it-IT', { maximumFractionDigits: 1 })} kWh` : null)}
        {riga('Acqua usata finora', s.litri != null ? `${(s.litri / 1000).toLocaleString('it-IT', { maximumFractionDigits: 1 })} litri` : null)}
      </div>
      <Fuori x={x} className="btn">Apri {x.app}</Fuori>
    </div>
  )
}
