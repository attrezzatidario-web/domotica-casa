import { useEffect, useRef, useState } from 'react'
import { Maximize2, Minimize2, RotateCcw, RotateCw } from 'lucide-react'
import { attivo, descrivi, inverti } from '../lib/casa.js'
import { icona } from '../ui/Dispositivo.jsx'

export default function Casa3D({ casa, fuoco, setFuoco, comanda, apri }) {
  const { pianta } = casa
  const tela = useRef(), scena = useRef(), segni = useRef({}), ultimi = useRef({})
  const [stato, setStato] = useState('carico')
  const [grande, setGrande] = useState(false)
  const [vicino, setVicino] = useState(false)
  const [visto, setVisto] = useState(false)
  const [volta, setVolta] = useState(0) // se il telefono libera la memoria grafica, il 3D si rifa' da capo
  const chiave = `${volta}${JSON.stringify(pianta)}`
  const tocca = useRef()
  const metti = (id) => {
    const e = segni.current[id], u = ultimi.current[id]
    if (!e || !u) return
    e.style.transform = u[0]; e.style.setProperty('--verso', u[1]); e.style.setProperty('--lungo', u[2])
  }
  // nella vista intera i sensori compaiono solo se segnalano un'apertura
  const visibili = casa.dispositivi.filter((x) => pianta.punti[x.punto] && (fuoco ? pianta.punti[x.punto].stanza === fuoco : x.tipo !== 'sensore' || attivo(x)))
  tocca.current = (s) => casa.stanze.some((x) => x.id === s) && setFuoco(s)

  useEffect(() => {
    let vivo = true, attesa = null
    const rifai = () => { if (document.visibilityState === 'visible') { document.removeEventListener('visibilitychange', rifai); attesa = setTimeout(() => vivo && setVolta((v) => v + 1), 300) } }
    setVisto(false); setStato('carico') // con una pianta nuova si riparte: comandi e luci vanno rimessi a posto
    import('./scena.js').then(({ creaScena }) => {
      if (!vivo) return
      scena.current = creaScena(tela.current, pianta, {
        proietta: (id, x, y, verso, lungo) => {
          ultimi.current[id] = [`translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`, `${verso.toFixed(3)}rad`, `${lungo.toFixed(1)}px`]
          metti(id)
        },
        tocca: (s) => tocca.current(s),
        zoomato: setVicino,
        apparsa: () => vivo && setVisto(true),
        persa: () => { if (!vivo) return; setVisto(false); document.addEventListener('visibilitychange', rifai); rifai() },
      })
      setStato('pronto')
    }).catch(() => vivo && setStato('errore'))
    return () => { vivo = false; clearTimeout(attesa); document.removeEventListener('visibilitychange', rifai); scena.current?.distruggi(); scena.current = null }
  }, [chiave])
  useEffect(() => { scena.current?.aggiorna(casa.dispositivi, visibili.map((x) => x.punto)) }, [casa.dispositivi, stato, fuoco])
  useEffect(() => { scena.current?.inquadra(fuoco) }, [fuoco, stato])

  useEffect(() => {
    scena.current?.libera(grande)
    if (!grande) return
    const tasto = (e) => e.key === 'Escape' && !document.querySelector('.dlg') && setGrande(false)
    const prima = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', tasto)
    return () => { document.body.style.overflow = prima; document.removeEventListener('keydown', tasto) }
  }, [grande, stato])

  if (stato === 'errore') return <p className="dc-vuoto">Il 3D non parte su questo dispositivo. Usa la sezione Stanze: i comandi sono gli stessi.</p>
  return (
    <div className={`dc-3d ${grande ? 'grande' : ''} ${fuoco ? '' : 'intera'}`}>
      <div className="dc-tela">
      <canvas key={chiave} ref={tela} className={visto ? 'pronta' : ''} role="img" aria-label="Il tuo appartamento in 3D" />
      {visto && visibili.map((x) => {
        const Icona = icona(x)
        const luce = x.tipo === 'luce'
        return (
          <div key={x.id} className="dc-segno" ref={(e) => { segni.current[x.punto] = e; metti(x.punto) }}>
            <i className="dc-filo" aria-hidden />
            <button className={x.tipo === 'sensore' ? (x.stato.aperto === null ? 'dc-ignoto' : attivo(x) ? 'dc-sens allerta' : 'dc-sens') : attivo(x) ? 'su' : ''} aria-pressed={luce ? attivo(x) : undefined} aria-label={`${x.nome}: ${descrivi(x)}`} onClick={() => (luce ? comanda(x.id, inverti(x)) : apri(x.id))}>
              <Icona className="dc-ico" aria-hidden />
            </button>
          </div>
        )
      })}
      {visto && (
        <div className="dc-gira">
          {vicino && <button className="dc-testo" onClick={() => scena.current.inquadra(fuoco)}>Vista intera</button>}
          <button aria-label="Gira a sinistra" onClick={() => scena.current.ruota(-Math.PI / 4)}><RotateCw className="dc-ico" /></button>
          <button aria-label="Gira a destra" onClick={() => scena.current.ruota(Math.PI / 4)}><RotateCcw className="dc-ico" /></button>
          <button aria-label={grande ? 'Riduci' : 'Schermo intero'} onClick={() => setGrande(!grande)}>{grande ? <Minimize2 className="dc-ico" /> : <Maximize2 className="dc-ico" />}</button>
        </div>
      )}
      </div>
      <div className="dc-vai" role="group" aria-label="Inquadra">
        <button aria-pressed={!fuoco} onClick={() => setFuoco(null)}>Tutta</button>
        {casa.stanze.filter((s) => pianta.locali[s.id]).map((s) => <button key={s.id} aria-pressed={fuoco === s.id} onClick={() => setFuoco(s.id)}>{s.nome}</button>)}
      </div>
    </div>
  )
}
