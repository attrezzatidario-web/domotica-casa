import { useEffect, useMemo, useRef, useState } from 'react'
import { LocateFixed } from 'lucide-react'
import { attivo, chiuso, descrivi, inverti, manopola, scritta } from '../lib/casa.js'
import { icona } from '../ui/Dispositivo.jsx'
import { Segmenti } from '../ui/Base.jsx'
import { useArmadio } from '../ui/Armadio.jsx'

// il 3D pesa qualche istante: si aspetta che il dito sia fermo da un attimo (al massimo 3 secondi)
let tocco = 0, giu = false
for (const [n, v] of [['touchstart', true], ['touchmove', true], ['touchend', false], ['touchcancel', false]]) addEventListener(n, () => { giu = v; tocco = Date.now() }, { passive: true, capture: true })
const calma = (fino = Date.now() + 3000) => new Promise((ok) => { const prova = () => (Date.now() > fino || (!giu && Date.now() - tocco > 350) ? ok() : setTimeout(prova, 100)); setTimeout(prova, 60) })

export default function Casa3D({ casa, fuoco, setFuoco, comanda, apri, piove, tvAccesa, luce: giornata }) {
  const { pianta } = casa
  const tela = useRef(), velo = useRef(), scena = useRef(), segni = useRef({}), ultimi = useRef({})
  const [stato, setStato] = useState('carico')
  const [vicino, setVicino] = useState(false)
  const [visto, setVisto] = useState(false)
  const [volta, setVolta] = useState(0) // se il telefono libera la memoria grafica, il 3D si rifa' da capo
  const impronta = useMemo(() => JSON.stringify(pianta), [pianta])
  const chiave = `${volta}${impronta}`
  const tocca = useRef()
  const metti = (id) => {
    const e = segni.current[id], u = ultimi.current[id]
    if (!e || !u) return
    e.style.transform = u[0]; e.style.setProperty('--verso', u[1]); e.style.setProperty('--lungo', u[2]); e.style.setProperty('--da', u[3])
  }
  // nella vista intera si vede solo cio' che e' acceso o aperto; dentro una stanza, tutto
  // un termometro non ha un posto suo: sta in quello della sua stanza ("temp-esterna" e' sul balcone)
  const [presa, setPresa] = useState(null) // { id, v, lato }: il segno che si sta regolando col dito
  const dispositivi = casa.dispositivi.map((x) => (x.tipo === 'termometro' && !x.punto ? { ...x, punto: `temp-${x.stanza}` } : x.id === presa?.id ? { ...x, stato: { ...x.stato, ...manopola(x).patch(presa.v) } } : x))
  const dito = useRef(null), appena = useRef(0)
  // tenendo premuto: chi ha una quantita' si regola scorrendo su e giu', gli altri aprono la loro scheda
  const premi = (x) => (e) => {
    if (e.button || !e.isPrimary) return
    const m = manopola(x), b = e.currentTarget, d = dito.current = { m, x, y0: e.clientY, x0: e.clientX, v: m?.v, su: false }
    try { b.setPointerCapture(e.pointerId) } catch { /* gia' rilasciato */ }
    d.t = setTimeout(() => {
      d.su = true
      if (!m) { dito.current = null; appena.current = Date.now(); return apri(x.id) }
      const r = tela.current.getBoundingClientRect(), q = b.getBoundingClientRect(), cx = (q.left + q.right) / 2 - r.left, cy = (q.top + q.bottom) / 2 - r.top
      d.y0 = d.y ?? d.y0
      setPresa({ id: x.id, v: m.v, lato: cx > r.width - 110 ? -1 : 1, largo: q.width / 2, giu: Math.max(84 - cy, Math.min(0, r.height - 84 - cy)) })
    }, 320)
  }
  const scorri = (e) => {
    const d = dito.current
    if (!d) return
    d.y = e.clientY
    if (!d.su) { if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 10) { clearTimeout(d.t); dito.current = null } return }
    const { min, max, passo } = d.m, v = Math.min(max, Math.max(min, Math.round((d.m.v + ((d.y0 - e.clientY) / 150) * (max - min)) / passo) * passo))
    if (v !== d.v) { d.v = v; setPresa((p) => p && { ...p, v }) }
  }
  const lascia = (e) => {
    const d = dito.current
    if (!d) return
    clearTimeout(d.t); dito.current = null
    if (!d.su) return
    appena.current = Date.now() // il tocco che segue non deve accendere o spegnere
    setPresa(null)
    if (e.type === 'pointerup' && d.v !== d.m.v) comanda(d.x.id, d.m.patch(d.v))
  }
  const accesa = (x) => x.tipo === 'tv' && tvAccesa
  const visibili = dispositivi.filter((x) => pianta.punti[x.punto] && (fuoco ? pianta.punti[x.punto].stanza === fuoco : (accesa(x) || attivo(x) || chiuso(x) || (x.tipo === 'termometro' && x.stato.temp != null)))).filter((x, i, l) => l.findIndex((y) => y.punto === x.punto) === i)
  // quanto e' largo il segno: serve a non farlo finire sugli altri
  const largo = (x) => { const s = scritta(x, tvAccesa); return s ? s.length * (fuoco ? 8.4 : 7.6) + (x.tipo === 'termometro' ? 4 : fuoco ? 28 : 24) : 0 }
  const armadio = useArmadio(pianta, scena, fuoco, stato)
  const azione = useRef()
  azione.current = armadio.tocco
  tocca.current = (s) => casa.stanze.some((x) => x.id === s) && setFuoco(s)

  useEffect(() => {
    let vivo = true, attesa = null
    const rifai = () => { if (document.visibilityState === 'visible') { document.removeEventListener('visibilitychange', rifai); attesa = setTimeout(() => vivo && setVolta((v) => v + 1), 300) } }
    setVisto(false); setStato('carico') // con una pianta nuova si riparte: comandi e luci vanno rimessi a posto
    import('./scena.js').then(async ({ creaScena }) => {
      if (vivo) await calma()
      if (!vivo) return
      scena.current = creaScena(tela.current, pianta, {
        velo: velo.current,
        proietta: (id, x, y, verso, lungo, da) => {
          ultimi.current[id] = [`translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`, `${verso.toFixed(3)}rad`, `${lungo.toFixed(1)}px`, `${da.toFixed(1)}px`]
          metti(id)
        },
        tocca: (s) => tocca.current(s),
        zoomato: setVicino,
        armadio: (c) => azione.current(c),
        apparsa: () => vivo && setVisto(true),
        persa: () => { if (!vivo) return; setVisto(false); document.addEventListener('visibilitychange', rifai); rifai() },
      })
      setStato('pronto')
    }).catch((e) => { console.error('3D', e.stack); vivo && setStato('errore') })
    return () => { vivo = false; clearTimeout(attesa); document.removeEventListener('visibilitychange', rifai); scena.current?.distruggi(); scena.current = null }
  }, [chiave])
  useEffect(() => { scena.current?.aggiorna(dispositivi, visibili.map((x) => x.punto), Object.fromEntries(visibili.map((x) => [x.punto, largo(x)]))) }, [casa.dispositivi, stato, fuoco, tvAccesa, presa?.v, presa?.id])
  useEffect(() => { scena.current?.inquadra(fuoco) }, [fuoco, stato])
  useEffect(() => { scena.current?.pioggia(piove) }, [piove, stato])
  useEffect(() => { scena.current?.tv(tvAccesa) }, [tvAccesa, stato])

  useEffect(() => { scena.current?.giornata(giornata) }, [giornata, stato])
  useEffect(() => { scena.current?.libera(true) }, [stato])

  if (stato === 'errore') return <p className="vuoto centro">Il 3D non parte su questo dispositivo. I comandi restano tutti qui sotto.</p>
  return (
    <div className="casa3d">
      <div className={`tela ${fuoco ? '' : 'intera'}`}>
        <canvas key={chiave} ref={tela} className={visto ? 'pronta' : ''} role="img" aria-label="Il tuo appartamento in 3D" />
        <canvas ref={velo} className="pioggia" aria-hidden />
        {!visto && <span className="attesa" role="status" aria-label="Preparo la casa" />}
        {visto && !armadio.aperto && visibili.map((x) => {
          const Icona = icona(x)
          const luce = x.tipo === 'luce', testo = scritta(x, tvAccesa)
          return (
            <div key={x.id} className={`dc-segno ${presa ? (presa.id === x.id ? 'preso' : 'sfuma') : ''}`} ref={(e) => { segni.current[x.punto] = e; metti(x.punto) }}>
              <i className="dc-filo" aria-hidden />
              <button className={`t-${x.tipo} ${x.tipo === 'termometro' && x.stanza === 'esterna' ? 'esterno ' : ''}${x.tipo === 'sensore' && x.stato.aperto === null ? 'ignoto' : accesa(x) || attivo(x) ? 'su' : chiuso(x) ? 'chiuso' : ''}`} aria-pressed={luce ? attivo(x) : undefined} aria-label={`${x.nome}: ${accesa(x) ? 'accesa' : descrivi(x)}`} onPointerDown={premi(x)} onPointerMove={scorri} onPointerUp={lascia} onPointerCancel={lascia} onContextMenu={(e) => e.preventDefault()}
                onClick={() => Date.now() - appena.current > 400 && (luce ? comanda(x.id, inverti(x)) : apri(x.id))}>
                {!(x.tipo === 'termometro' && testo) && <span className="dc-ico" aria-hidden><Icona className="ico orlo" /><Icona className="ico" /></span>}
                {testo && <b>{testo}</b>}
              </button>
              {presa?.id === x.id && (() => { const m = manopola(x); return (
                <span className={`dc-leva t-${x.tipo}`} style={{ '--q': (presa.v - m.min) / (m.max - m.min), left: presa.lato * (presa.largo + 44), top: presa.giu }} aria-hidden><i /><b>{m.testo(presa.v)}</b></span>
              ) })()}
            </div>
          )
        })}
        {visto && vicino && !armadio.aperto && <button className="tondo vetro centra" aria-label="Rimetti al centro" onClick={() => scena.current.inquadra(fuoco)}><LocateFixed className="ico" /></button>}
        {visto && armadio.tasti}
      </div>
      {armadio.finestra}
      <Segmenti className="stanze vetro" etichetta="Stanza" scelta={fuoco} cambia={setFuoco} voci={[[null, 'Tutta'], ...casa.stanze.filter((s) => pianta.locali[s.id]).map((s) => [s.id, s.nome])]} />
    </div>
  )
}
