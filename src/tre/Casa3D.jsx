import { useEffect, useRef, useState } from 'react'
import { RotateCcw, RotateCw } from 'lucide-react'
import { attivo, descrivi, inverti } from '../lib/casa.js'
import { icona } from '../ui/Dispositivo.jsx'

export default function Casa3D({ casa, fuoco, setFuoco, comanda, apri }) {
  const { pianta } = casa
  const tela = useRef(), scena = useRef(), segni = useRef({}), ultimi = useRef({})
  const [stato, setStato] = useState('carico')
  const tocca = useRef()
  // nella vista intera i sensori compaiono solo se segnalano un'apertura
  const visibili = casa.dispositivi.filter((x) => pianta.punti[x.punto] && (fuoco ? pianta.punti[x.punto].stanza === fuoco : x.tipo !== 'sensore' || attivo(x)))
  tocca.current = (s) => casa.stanze.some((x) => x.id === s) && setFuoco(s)

  useEffect(() => {
    let vivo = true
    setStato('carico') // con una pianta nuova si riparte: comandi e luci vanno rimessi a posto
    import('./scena.js').then(({ creaScena }) => {
      if (!vivo) return
      scena.current = creaScena(tela.current, pianta, {
        proietta: (id, x, y) => {
          ultimi.current[id] = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
          if (segni.current[id]) segni.current[id].style.transform = ultimi.current[id]
        },
        tocca: (s) => tocca.current(s),
      })
      setStato('pronto')
    }).catch(() => vivo && setStato('errore'))
    return () => { vivo = false; scena.current?.distruggi(); scena.current = null }
  }, [JSON.stringify(pianta)])
  useEffect(() => { scena.current?.aggiorna(casa.dispositivi, visibili.map((x) => x.punto)) }, [casa.dispositivi, stato, fuoco])
  useEffect(() => { scena.current?.inquadra(fuoco) }, [fuoco, stato])

  if (stato === 'errore') return <p className="dc-vuoto">Il 3D non parte su questo dispositivo. Usa la sezione Stanze: i comandi sono gli stessi.</p>
  return (
    <div className="dc-3d">
      <div className="dc-tela">
      <canvas ref={tela} role="img" aria-label="Il tuo appartamento in 3D" />
      {stato === 'pronto' && visibili.map((x) => {
        const Icona = icona(x)
        const luce = x.tipo === 'luce'
        return (
          <div key={x.id} className="dc-segno" ref={(e) => { segni.current[x.punto] = e; if (e) e.style.transform = ultimi.current[x.punto] ?? '' }}>
            <button className={x.tipo === 'sensore' ? (x.stato.aperto === null ? 'dc-ignoto' : attivo(x) ? 'dc-sens allerta' : 'dc-sens') : attivo(x) ? 'su' : ''} aria-pressed={luce ? attivo(x) : undefined} aria-label={`${x.nome}: ${descrivi(x)}`} onClick={() => (luce ? comanda(x.id, inverti(x)) : apri(x.id))}>
              <Icona className="dc-ico" aria-hidden />
            </button>
          </div>
        )
      })}
      {stato === 'pronto' && (
        <div className="dc-gira">
          <button aria-label="Gira a sinistra" onClick={() => scena.current.ruota(-Math.PI / 4)}><RotateCw className="dc-ico" /></button>
          <button aria-label="Gira a destra" onClick={() => scena.current.ruota(Math.PI / 4)}><RotateCcw className="dc-ico" /></button>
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
