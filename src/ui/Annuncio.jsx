import { useEffect, useRef, useState } from 'react'
import { Check, Mic, Pause, Play, Send, Square, Trash2, TriangleAlert, Volume2 } from 'lucide-react'
import { alexa } from '../lib/server.js'
import { inBase64, inMp3, MASSIMO, registratore } from '../lib/registra.js'
import { Segmenti } from './Base.jsx'

const PRONTE = ['Sto arrivando', 'È pronto', 'Chiamami']
const ESITI = {
  attesa: ['Lo sto mandando all’Echo', 'Di solito bastano pochi secondi'],
  detto: ['Detto in casa', 'L’Echo ha preso il messaggio'],
  perso: ['L’Echo non ha risposto', 'Controlla che sia acceso e che ci sia la routine di questo volume'],
  errore: ['Non inviato', 'Riprova fra poco'],
}
const tempo = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const memoria = { leggi: () => { try { return localStorage.getItem('volume-echo') } catch { return null } }, scrivi: (v) => { try { localStorage.setItem('volume-echo', v) } catch { /* niente */ } } }
// gli ultimi testi mandati da questo telefono
const inviati = { leggi: () => { try { return JSON.parse(localStorage.getItem('detti-echo')) ?? [] } catch { return [] } }, scrivi: (v) => { try { localStorage.setItem('detti-echo', JSON.stringify(v)) } catch { /* niente */ } } }
const ora = (t) => { const d = new Date(t); return d.toDateString() === new Date().toDateString() ? d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }) }

// Un solo anello per tutto l'invio: gira mentre si aspetta, poi si chiude con la spunta (o l'avviso).
function Invio({ esito }) {
  const [titolo, sotto] = ESITI[esito]
  const Icona = { attesa: Volume2, detto: Check }[esito] ?? TriangleAlert
  return (
    <div className={`voce-invio ${esito === 'attesa' ? 'in-corso' : esito}`} role="status">
      <span className="anello" aria-hidden><svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="28" /><circle className="arco" cx="32" cy="32" r="28" pathLength="100" /></svg><Icona key={esito} className="ico" /></span>
      <b>{titolo}</b><small>{sotto}</small>
    </div>
  )
}

function Ascolta({ voce, togli }) {
  const suono = useRef(), [va, setVa] = useState(false), [fatto, setFatto] = useState(0)
  return (
    <div className="ascolta">
      <audio ref={suono} src={voce.url} preload="auto" onPlay={() => setVa(true)} onPause={() => setVa(false)} onEnded={() => { setVa(false); setFatto(0) }} onTimeUpdate={(e) => setFatto(e.target.currentTime / voce.durata)} />
      <button className="tondo suona" aria-label={va ? 'Pausa' : 'Riascolta'} onClick={() => (va ? suono.current.pause() : suono.current.play())}>{va ? <Pause className="ico" aria-hidden /> : <Play className="ico" aria-hidden />}</button>
      <span className="onde" aria-hidden>{voce.onde.map((h, i) => <i key={i} className={i / voce.onde.length < fatto ? 'gia' : ''} style={{ transform: `scaleY(${h})` }} />)}</span>
      <small>{tempo(voce.durata)}</small>
      <button className="tondo piccolo" aria-label="Elimina la registrazione" onClick={togli}><Trash2 className="ico" aria-hidden /></button>
    </div>
  )
}

// Scrivi o registra: l'Echo lo dice in casa, al volume scelto. Il riquadro in alto ha sempre la stessa misura.
export default function Annuncio() {
  const [testo, setTesto] = useState('')
  const [livello, setLivello] = useState(memoria.leggi() ?? 'medio')
  const [passo, setPasso] = useState('scrivi') // scrivi, registra, prepara, manda
  const [secondi, setSecondi] = useState(0)
  const [voce, setVoce] = useState(null)
  const [esito, setEsito] = useState(null)
  const [errore, setErrore] = useState('')
  const [ultimi, setUltimi] = useState(inviati.leggi)
  const reg = useRef(null), vivo = useRef(true), torna = useRef()

  useEffect(() => { vivo.current = true; return () => { vivo.current = false; clearTimeout(torna.current); reg.current?.ferma() } }, [])
  useEffect(() => () => voce && URL.revokeObjectURL(voce.url), [voce])
  useEffect(() => {
    if (passo !== 'registra') return
    const inizio = Date.now()
    const t = setInterval(() => { const s = (Date.now() - inizio) / 1000; setSecondi(s); if (s >= MASSIMO) ferma() }, 200)
    return () => clearInterval(t)
  }, [passo])

  const prova = async (fai) => { setErrore(''); try { await fai() } catch (e) { if (vivo.current) { setErrore(e.message); setPasso('scrivi') } } }
  const parti = () => prova(async () => {
    setVoce(null); setPasso('prepara')
    const r = await registratore()
    if (!vivo.current) return r.ferma()
    reg.current = r; setSecondi(0); setPasso('registra')
  })
  const ferma = () => prova(async () => {
    const r = reg.current
    if (!r) return
    reg.current = null; setPasso('prepara')
    const { mp3, durata, onde } = await inMp3(await r.ferma())
    if (vivo.current) { setVoce({ mp3, durata, onde, url: URL.createObjectURL(mp3) }); setPasso('scrivi') }
  })
  const manda = async () => {
    setErrore(''); setPasso('manda'); setEsito('attesa')
    let stato = 'attesa'
    try {
      const { id } = await alexa({ azione: 'messaggio', livello, ...(voce ? { audio: await inBase64(voce.mp3) } : { testo }) })
      while (vivo.current && stato === 'attesa') { // si aspetta che l'Echo lo prenda davvero
        await new Promise((r) => setTimeout(r, 1500))
        stato = (await alexa({ azione: 'esito', id }).catch(() => ({ stato: 'attesa' }))).stato
      }
    } catch { stato = 'errore' }
    if (!vivo.current) return
    setEsito(stato)
    if (stato === 'detto') {
      if (!voce) { const t = testo.trim(), l = [{ t: Date.now(), testo: t }, ...ultimi.filter((u) => u.testo !== t)].slice(0, 4); setUltimi(l); inviati.scrivi(l) }
      setVoce(null); setTesto('')
    } // se va male il messaggio resta, pronto da rimandare
    torna.current = setTimeout(() => { setEsito(null); setPasso('scrivi') }, stato === 'detto' ? 2600 : 5000)
  }

  const fermo = passo === 'prepara' || passo === 'manda'
  return (
    <section className="annuncio" aria-label="Parla in casa">
      <div className="voce-riquadro">
        {esito ? <Invio esito={esito} />
          : passo === 'registra' ? <div className="registra" role="status"><span className="onda" aria-hidden>{[0, 1, 2, 3, 4].map((i) => <i key={i} />)}</span><b>{tempo(secondi)}</b><small>massimo {MASSIMO} secondi</small></div>
          : voce ? <Ascolta voce={voce} togli={() => setVoce(null)} />
          : <textarea maxLength={300} placeholder="Scrivi cosa deve dire" aria-label="Messaggio" value={testo} disabled={fermo} onChange={(e) => setTesto(e.target.value)} />}
      </div>
      <div className="pronte">{PRONTE.map((p) => <button key={p} disabled={fermo || passo === 'registra' || !!voce} onClick={() => setTesto(p)}>{p}</button>)}</div>
      <div className="volume-echo"><small>Volume</small>
        <Segmenti etichetta="Volume" voci={[['basso', 'Basso'], ['medio', 'Medio'], ['alto', 'Alto']]} scelta={livello} cambia={(v) => { if (!fermo) { setLivello(v); memoria.scrivi(v) } }} />
      </div>
      <div className="lav-tasti">
        {passo === 'registra'
          ? <button className="btn rosso" onClick={ferma}><Square className="ico" aria-hidden />Ferma</button>
          : <button className="btn" disabled={fermo} onClick={parti}><Mic className="ico" aria-hidden />{voce ? 'Rifai' : 'Registra'}</button>}
        <button className="btn pieno" disabled={fermo || passo === 'registra' || (!voce && !testo.trim())} onClick={manda}><Send className="ico" aria-hidden />Invia</button>
      </div>
      <p className="errore centro" role="alert">{errore}</p>
      {ultimi.length > 0 && <div className="ultimi"><small>Inviati da qui, tocca per ripetere</small>
        {ultimi.map((u) => <button key={u.t} disabled={fermo || passo === 'registra' || !!voce} onClick={() => setTesto(u.testo)}><span>{u.testo}</span><time>{ora(u.t)}</time></button>)}
      </div>}
    </section>
  )
}
