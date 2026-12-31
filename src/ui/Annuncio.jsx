import { useEffect, useRef, useState } from 'react'
import { Mic, Send, Square, Trash2 } from 'lucide-react'
import { alexa } from '../lib/server.js'
import { inBase64, inMp3, MASSIMO, registratore } from '../lib/registra.js'
import { Segmenti } from './Base.jsx'

const PRONTE = ['Sto arrivando', 'È pronto da mangiare', 'Chiamami appena puoi']
const ESITI = { attesa: 'Lo sto mandando all’Echo…', detto: 'Detto in casa', perso: 'L’Echo non ha risposto. Controlla che sia acceso e che la routine di questo volume esista.', errore: 'Non sono riuscito ad avvisare l’Echo. Riprova.' }
const tempo = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const memoria = { leggi: () => { try { return localStorage.getItem('volume-echo') } catch { return null } }, scrivi: (v) => { try { localStorage.setItem('volume-echo', v) } catch { /* niente */ } } }

// Scrivi o registra: l'Echo lo dice in casa, al volume scelto.
export default function Annuncio() {
  const [testo, setTesto] = useState('')
  const [livello, setLivello] = useState(memoria.leggi() ?? 'medio')
  const [passo, setPasso] = useState('scrivi') // scrivi, registra, prepara, ascolta, manda
  const [secondi, setSecondi] = useState(0)
  const [voce, setVoce] = useState(null)
  const [esito, setEsito] = useState(null)
  const [errore, setErrore] = useState('')
  const reg = useRef(null), vivo = useRef(true), mandato = useRef(null)

  useEffect(() => { vivo.current = true; return () => { vivo.current = false; reg.current?.ferma() } }, [])
  useEffect(() => () => voce && URL.revokeObjectURL(voce.url), [voce])
  useEffect(() => {
    if (passo !== 'registra') return
    const inizio = Date.now()
    const t = setInterval(() => { const s = (Date.now() - inizio) / 1000; setSecondi(s); if (s >= MASSIMO) ferma() }, 200)
    return () => clearInterval(t)
  }, [passo])

  const prova = async (fai, dopo) => { setErrore(''); setEsito(null); try { await fai() } catch (e) { if (vivo.current) { setErrore(e.message); setPasso(dopo) } } }
  const parti = () => prova(async () => {
    setPasso('prepara')
    const r = await registratore()
    if (!vivo.current) return r.ferma()
    reg.current = r; setSecondi(0); setPasso('registra')
  }, 'scrivi')
  const ferma = () => prova(async () => {
    const r = reg.current
    if (!r) return
    reg.current = null; setPasso('prepara')
    const { mp3, durata } = await inMp3(await r.ferma())
    if (vivo.current) { setVoce({ mp3, durata, url: URL.createObjectURL(mp3) }); setPasso('ascolta') }
  }, 'scrivi')
  const manda = () => prova(async () => {
    const era = voce ? 'ascolta' : 'scrivi'
    setPasso('manda')
    try {
      const { id } = await alexa({ azione: 'messaggio', livello, ...(voce ? { audio: await inBase64(voce.mp3) } : { testo }) })
      if (!vivo.current) return
      mandato.current = id
      setEsito('attesa'); setPasso('scrivi'); setVoce(null); setTesto('')
      // si aspetta che l'Echo lo dica davvero
      while (vivo.current && mandato.current === id) {
        await new Promise((r) => setTimeout(r, 2000))
        const { stato } = await alexa({ azione: 'esito', id }).catch(() => ({ stato: 'attesa' }))
        if (vivo.current && mandato.current === id) setEsito(stato)
        if (stato !== 'attesa') break
      }
    } catch (e) { if (vivo.current) setPasso(era); throw e }
  }, voce ? 'ascolta' : 'scrivi')

  const fermo = passo === 'prepara' || passo === 'manda'
  return (
    <section className="annuncio" aria-label="Parla in casa">
      <div className="sez"><h2>Parla in casa</h2></div>
      {passo === 'registra' ? (
        <div className="registra" role="status"><i aria-hidden /><b>{tempo(secondi)}</b><small>massimo {MASSIMO} secondi</small></div>
      ) : voce ? (
        <div className="ascolta"><audio controls src={voce.url} /><button className="tondo piccolo" aria-label="Elimina la registrazione" disabled={fermo} onClick={() => { setVoce(null); setPasso('scrivi') }}><Trash2 className="ico" aria-hidden /></button></div>
      ) : <>
        <textarea rows={3} maxLength={300} placeholder="Scrivi cosa deve dire" aria-label="Messaggio" value={testo} disabled={fermo} onChange={(e) => setTesto(e.target.value)} />
        <div className="pronte">{PRONTE.map((p) => <button key={p} disabled={fermo} onClick={() => setTesto(p)}>{p}</button>)}</div>
      </>}
      <div className="volume-echo"><small>Volume</small>
      <Segmenti etichetta="Volume" voci={[['basso', 'Basso'], ['medio', 'Medio'], ['alto', 'Alto']]} scelta={livello} cambia={(v) => { setLivello(v); memoria.scrivi(v) }} /></div>
      <div className="lav-tasti">
        {passo === 'registra'
          ? <button className="btn rosso" onClick={ferma}><Square className="ico" aria-hidden />Ferma</button>
          : <button className="btn" disabled={fermo} onClick={() => { setVoce(null); parti() }}><Mic className="ico" aria-hidden />{passo === 'prepara' ? 'Attendi…' : voce ? 'Rifai' : 'Registra'}</button>}
        <button className="btn pieno" disabled={fermo || passo === 'registra' || (!voce && !testo.trim())} onClick={manda}><Send className="ico" aria-hidden />{passo === 'manda' ? 'Invio…' : 'Invia'}</button>
      </div>
      {errore && <p className="errore centro" role="alert">{errore}</p>}
      {esito && !errore && <p className={`esito ${esito}`} role="status">{ESITI[esito]}</p>}
    </section>
  )
}
