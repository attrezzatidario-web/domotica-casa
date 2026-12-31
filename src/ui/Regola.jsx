import { benessere, rugiada } from '../../supabase/functions/scene/meteo.js'
import { useEffect, useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import qrcode from 'qrcode-generator'
import { bimbyFase, descrivi, gradi, secondiBimby, testoWifi } from '../lib/casa.js'
import { Batteria, Fuori } from './Dispositivo.jsx'
import { Segmenti } from './Base.jsx'
import Alexa from './Alexa.jsx'
import Contatore from './Contatore.jsx'
import Lavatrice from './Lavatrice.jsx'
import Tv from './Tv.jsx'
import Corsa from './Corsa.jsx'

// Cursore verticale grande: si vede mentre si trascina, il comando parte quando si lascia.
function Leva({ etichetta, valore, min = 0, cambia, tapparella }) {
  const [mio, setMio] = useState(null)
  const v = mio ?? valore
  const leggi = (e) => { const r = e.currentTarget.getBoundingClientRect(); return Math.round(Math.min(100, Math.max(min, (1 - (e.clientY - r.top) / r.height) * 100))) }
  const tasti = { ArrowUp: 5, ArrowRight: 5, ArrowDown: -5, ArrowLeft: -5 }
  return (
    <div className="leva-box">
      <b>{v}%</b>
      <div className={`leva ${tapparella ? 'telo' : ''}`} role="slider" tabIndex={0} aria-label={etichetta} aria-valuemin={min} aria-valuemax={100} aria-valuenow={v} aria-orientation="vertical"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setMio(leggi(e)) }}
        onPointerMove={(e) => mio != null && setMio(leggi(e))}
        onPointerUp={(e) => { if (mio != null) cambia(leggi(e)); setMio(null) }}
        onPointerCancel={() => setMio(null)}
        onKeyDown={(e) => { if (tasti[e.key]) { e.preventDefault(); cambia(Math.min(100, Math.max(min, valore + tasti[e.key]))) } }}>
        <i style={{ transform: `scaleY(${(tapparella ? 100 - v : v) / 100})` }} />
      </div>
    </div>
  )
}

// Quadrante del clima: la temperatura si sceglie girando il dito lungo l'arco (o con + e -).
function Quadrante({ stato, passo, cambia }) {
  const [mio, setMio] = useState(null)
  const v = mio ?? stato.target
  const leggi = (e) => {
    const r = e.currentTarget.getBoundingClientRect()
    const a = (Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) * 180) / Math.PI
    const t = ((a - 135 + 720) % 360) / 270
    return Math.round((16 + 14 * (t > 1 ? (t > 7 / 6 ? 0 : 1) : t)) / passo) * passo
  }
  return (
    <div className={`quadrante ${stato.on ? stato.modo === 'Freddo' ? 'freddo' : 'caldo' : ''} ${mio != null ? 'muove' : ''}`} role="slider" tabIndex={0} aria-label="Temperatura" aria-valuemin={16} aria-valuemax={30} aria-valuenow={v}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setMio(leggi(e)) }}
      onPointerMove={(e) => mio != null && setMio(leggi(e))}
      onPointerUp={(e) => { if (mio != null) cambia(leggi(e)); setMio(null) }}
      onPointerCancel={() => setMio(null)}
      onKeyDown={(e) => { const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); cambia(Math.min(30, Math.max(16, stato.target + d * passo))) } }}>
      <svg viewBox="0 0 200 200" aria-hidden>
        <circle cx="100" cy="100" r="88" pathLength="100" />
        <circle className="arco" cx="100" cy="100" r="88" pathLength="100" style={{ strokeDashoffset: 100 - ((v - 16) / 14) * 75 }} />
        <g style={{ transform: `rotate(${((v - 16) / 14) * 270}deg)` }}><circle className="pomello" cx="188" cy="100" r="7" /></g>
      </svg>
      <div aria-live="polite"><b>{gradi(v)}</b>{stato.temp != null && <small>Ora {gradi(stato.temp)}</small>}</div>
    </div>
  )
}

// Gli stessi nomi e lo stesso ordine dell'elenco di eWeLink: alarm0, alarm1, ...
const MELODIE = ['Sirena classica', 'Sirena fissa', 'Sirena crescente', 'Sirena di avviso', 'Sirena rapida', 'Sirena di emergenza', 'Cinguettio', 'Due toni', 'Intermittente', 'Impulsi']
const VOLUMI = ['Basso', 'Medio', 'Alto', 'Massimo']
const numeri = (n) => Array.from({ length: n }, (_, i) => i)

// Il primo tocco chiede conferma: e' una sirena vera. Dopo, lo stesso tasto serve a fermarla.
function Prova({ x, prova }) {
  const [passo, setPasso] = useState('fermo') // fermo, conferma, suona
  const { durata, volume } = x.stato.impostazioni
  useEffect(() => {
    if (passo === 'fermo') return
    const t = setTimeout(() => setPasso('fermo'), passo === 'suona' ? durata * 1000 : 5000)
    return () => clearTimeout(t)
  }, [passo, durata])
  const tocca = async () => {
    if (passo === 'fermo') return setPasso('conferma')
    if (passo === 'conferma') { setPasso('suona'); if (!(await prova(x, true))) setPasso('fermo'); return }
    if (await prova(x, false)) setPasso('fermo')
  }
  const quanto = durata < 60 ? `${durata} s` : `${Math.floor(durata / 60)} min${durata % 60 ? ` ${durata % 60} s` : ''}`
  return (
    <div className="pila">
      <button className={`btn pieno ${passo === 'fermo' ? '' : 'rosso'}`} disabled={x.stato.fuori} onClick={tocca}>
        {passo === 'fermo' ? 'Prova sirena' : passo === 'conferma' ? 'Tocca ancora per farla suonare' : 'Ferma'}
      </button>
      <p className="vuoto centro" aria-live="polite">Suona per {quanto}, volume {VOLUMI[volume]?.toLowerCase()}</p>
    </div>
  )
}

function Centralina({ x }) {
  const { fuori, collegati, muti, firmware, segnale } = x.stato
  const voci = [['Sensori e sirena collegati', collegati], ['Che non rispondono', muti], ['Segnale Wi-Fi', segnale != null ? `${segnale} dBm` : null], ['Versione software', firmware]].filter(([, v]) => v != null)
  return (
    <div className="pila">
      <p className={`grande ${fuori ? 'allerta' : ''}`}>{descrivi(x)}</p>
      {voci.length > 0 && !fuori && <dl className="dati">{voci.map(([n, v]) => <div key={n}><dt>{n}</dt><dd>{v}</dd></div>)}</dl>}
      <p className="vuoto centro">La centralina non ha una pagina propria: per abbinare nuovi sensori o aggiornarla si usa l'app eWeLink.</p>
    </div>
  )
}

function Sirena({ x, manda, prova }) {
  const { impostazioni: s, corrente, fuori } = x.stato
  const cambia = (cosa) => manda({ impostazioni: { ...s, ...cosa } })
  const durata = (min, sec) => cambia({ durata: Math.min(900, Math.max(1, min * 60 + sec)) })
  const scelta = (nome, valore, voci, fai) => (
    <label><span>{nome}</span>
      <select value={valore} onChange={(e) => fai(e.target.value)}>{voci.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
    </label>
  )
  const levetta = (nome, chiave) => (
    <label><span>{nome}</span><input type="checkbox" role="switch" className="levetta" checked={s[chiave]} onChange={(e) => cambia({ [chiave]: e.target.checked })} /></label>
  )
  const min = s && Math.floor(s.durata / 60), sec = s && s.durata % 60
  return (
    <div className="pila">
      <p className={`grande ${x.stato.suona || corrente === false ? 'allerta' : ''}`}>{descrivi(x)}</p>
      {s ? (
        <fieldset className="elenco" disabled={fuori}>
          {levetta('Suono', 'suono')}
          {levetta('Luce', 'luce')}
          {scelta('Melodia', s.melodia, [...new Set([...MELODIE.map((_, i) => `alarm${i}`), s.melodia])].map((v) => [v, MELODIE[v.slice(5)] ?? `Melodia ${+v.slice(5) + 1}`]), (melodia) => cambia({ melodia }))}
          {scelta('Volume', s.volume, VOLUMI.map((t, i) => [i, t]), (v) => cambia({ volume: +v }))}
          <div><span>Durata</span><span className="durata">
            <select aria-label="Minuti" value={min} onChange={(e) => durata(+e.target.value, sec)}>{numeri(16).map((n) => <option key={n} value={n}>{n} min</option>)}</select>
            <select aria-label="Secondi" value={sec} onChange={(e) => durata(min, +e.target.value)}>{numeri(60).map((n) => <option key={n} value={n}>{n} s</option>)}</select>
          </span></div>
        </fieldset>
      ) : <p className="vuoto">Le impostazioni compaiono dopo la prima lettura da eWeLink.</p>}
      {s && <Prova x={x} prova={prova} />}
      {corrente !== undefined && <p className="vuoto centro">{corrente ? 'Alimentata dalla presa' : 'Sta andando a batteria'}</p>}
    </div>
  )
}

// Il QR si disegna sempre nero su bianco, anche col tema scuro: cosi' lo leggono tutti.
function Qr({ testo }) {
  const q = qrcode(0, 'M')
  q.addData(testo, 'Byte'); q.make()
  const n = q.getModuleCount()
  const d = numeri(n).flatMap((y) => numeri(n).map((x) => (q.isDark(y, x) ? `M${x + 2} ${y + 2}h1v1h-1z` : ''))).join('')
  return <svg className="qr" viewBox={`0 0 ${n + 4} ${n + 4}`} role="img" aria-label="Codice QR del Wi-Fi"><rect width="100%" height="100%" fill="#fff" /><path d={d} fill="#000" /></svg>
}
qrcode.stringToBytes = (s) => [...new TextEncoder().encode(s)]

function Modem({ x, manda }) {
  const { rete, chiave, linea } = x.stato
  const [scrive, setScrive] = useState(false)
  const salva = (e) => {
    e.preventDefault()
    const f = new FormData(e.target)
    manda({ rete: f.get('rete').trim(), chiave: f.get('chiave') })
    setScrive(false)
  }
  return (
    <div className="pila">
      <p className={`grande ${linea === false ? 'allerta' : ''}`}>{descrivi(x)}</p>
      {linea === false && <p className="vuoto centro">Nessun apparecchio di casa risponde: controlla modem e corrente.</p>}
      {rete && !scrive ? <>
        <Qr testo={testoWifi(rete, chiave)} />
        <p className="vuoto centro">{rete}. Inquadra con la fotocamera per collegarti.</p>
        <button className="btn" onClick={() => setScrive(true)}>Cambia rete o password</button>
      </> : (
        <form className="pila" onSubmit={salva}>
          <label className="campo"><small>Nome della rete Wi-Fi</small><input name="rete" required maxLength={32} defaultValue={rete} autoCapitalize="off" autoCorrect="off" /></label>
          <label className="campo"><small>Password del Wi-Fi</small><input name="chiave" type="password" maxLength={63} defaultValue={chiave} autoComplete="off" /></label>
          <button className="btn pieno">Crea il QR</button>
        </form>
      )}
      <a className="btn" href="http://192.168.1.1" target="_blank" rel="noreferrer">Apri la pagina del modem</a>
      <p className="vuoto centro">La pagina del modem si apre solo quando sei sul Wi-Fi di casa.</p>
    </div>
  )
}

// Solo da guardare: il Bimby non si puo' avviare ne' comandare da fuori.
function Bimby({ x }) {
  const s = x.stato, fase = bimbyFase(s), resto = secondiBimby(s, fase)
  const [, batti] = useState(0)
  useEffect(() => {
    if (fase !== 'cottura') return
    const t = setInterval(() => batti((n) => n + 1), 1000)
    return () => clearInterval(t)
  }, [fase])
  const attivo = fase !== 'fermo'
  return (
    <div className="pila">
      <p className="grande">{fase === 'cottura' && resto != null ? `${Math.floor(resto / 60)}:${String(resto % 60).padStart(2, '0')}` : descrivi(x)}</p>
      {attivo && s.ricetta && <p className="centro"><b>{s.ricetta}</b></p>}
      {attivo && s.passo && <p className="vuoto centro">{s.passo}</p>}
      {attivo && (s.temperatura != null || s.obiettivo != null) && (
        <div className="elenco">
          {s.temperatura != null && <div><span>Temperatura</span><span>{gradi(s.temperatura)}</span></div>}
          {s.obiettivo != null && <div><span>Impostata</span><span>{gradi(s.obiettivo)}</span></div>}
        </div>
      )}
      {attivo && s.messaggio && <p className="vuoto centro">{s.messaggio}</p>}
      {!attivo && <p className="vuoto centro">{s.collegato === false ? 'Il server non riesce a collegarsi a Cookidoo.' : 'Quando avvii una cottura, la vedi qui.'}</p>}
    </div>
  )
}

function Tapparella({ x, manda, ferma, regola }) {
  const [regolo, setRegolo] = useState(false)
  if (regolo) return <Corsa x={x} regola={regola} fine={() => setRegolo(false)} />
  return (
    <div className="pila">
      <Leva tapparella etichetta="Apertura" valore={x.stato.pos} cambia={(pos) => manda({ pos })} />
      <Segmenti etichetta="Posizione" voci={[[0, 'Chiusa'], [50, 'Metà'], [100, 'Aperta']]} scelta={x.stato.pos} cambia={(pos) => manda({ pos })} />
      {x.ewelink && <button className="btn" onClick={() => ferma(x)}>Ferma</button>}
      {x.ewelink && <button className="btn" onClick={() => setRegolo(true)}>Regola le posizioni</button>}
    </div>
  )
}

export default function Regola(p) {
  return <><Comandi {...p} />{p.x.stato.batteria != null && <p className="riga-batteria"><Batteria x={p.x} /></p>}</>
}

function Comandi({ x, comanda, ferma, prova, regolaCorsa, consumo, energia, salvaEnergia }) {
  const { tipo, stato } = x
  const manda = (patch) => comanda(x.id, patch)
  if (tipo === 'sensore')
    return (
      <div className="pila">
        <p className={`grande ${stato.aperto ? 'allerta' : ''}`}>{descrivi(x)}</p>
        {!x.ewelink && <p className="vuoto">Mostrerà aperta o chiusa quando colleghi Sonoff dalle impostazioni.</p>}
      </div>
    )
  if (tipo === 'bimby') return <Bimby x={x} />
  if (tipo === 'termometro') return stato.temp == null ? <p className="vuoto centro">Il sensore non risponde.</p> : (
    <div className="pila">
      <p className="grande">{gradi(stato.temp)} · {Math.round(stato.um)}%</p>
      <p className="vuoto centro">{benessere(stato).testo} · punto di rugiada {gradi(Math.round(rugiada(stato.temp, stato.um) * 10) / 10)}</p>
    </div>
  )
  if (tipo === 'modem') return <Modem x={x} manda={manda} />
  if (tipo === 'centralina') return <Centralina x={x} />
  if (tipo === 'sirena') return <Sirena x={x} manda={manda} prova={prova} />
  if (tipo === 'movimento')
    return <p className="grande">{descrivi(x)}</p>
  if (tipo === 'lavatrice') return <Lavatrice x={x} consumo={consumo} prezzo={energia?.prezzo} />
  if (tipo === 'alexa') return <Alexa />
  if (tipo === 'contatore') return <Contatore x={x} energia={energia} salva={salvaEnergia} />
  if (tipo === 'tv') return <Tv x={x} />
  const acceso = <Segmenti etichetta="Acceso o spento" voci={tipo === 'clima' ? [[false, 'Spento'], [true, 'Acceso']] : [[false, 'Spenta'], [true, 'Accesa']]} scelta={stato.on} cambia={(on) => manda({ on })} />

  if (tipo === 'luce')
    return <div className="pila">{stato.lum != null && <Leva etichetta="Luminosità" min={1} valore={stato.on ? stato.lum : 1} cambia={(lum) => manda({ lum, on: true })} />}{acceso}</div>

  if (tipo === 'tapparella') return <Tapparella x={x} manda={manda} ferma={ferma} regola={regolaCorsa} />

  if (tipo === 'clima') {
    const mezzo = x.hon ? 1 : 0.5 // hOn accetta solo gradi interi
    const passo = (n) => manda({ target: Math.min(30, Math.max(16, stato.target + n)), on: true })
    return (
      <div className="pila">
        <Quadrante stato={stato} passo={mezzo} cambia={(target) => manda({ target, on: true })} />
        <div className="piumeno">
          <button className="tondo" disabled={stato.target <= 16} aria-label="Abbassa la temperatura" onClick={() => passo(-mezzo)}><Minus className="ico" /></button>
          <button className="tondo" disabled={stato.target >= 30} aria-label="Alza la temperatura" onClick={() => passo(mezzo)}><Plus className="ico" /></button>
        </div>
        {acceso}
        <Segmenti etichetta="Modalità" voci={['Caldo', 'Freddo', 'Auto', ...(x.hon ? ['Secco', 'Aria'] : [])].map((m) => [m, m])} scelta={stato.modo} cambia={(modo) => manda(x.hon ? { modo, on: true } : { modo })} />
      </div>
    )
  }
  if (tipo === 'elettrodomestico') return <><p className="grande">{stato.fase}</p><Fuori x={x} className="btn pieno">Comanda con {x.app}</Fuori></>
  return <div className="pila">{acceso}</div>
}
