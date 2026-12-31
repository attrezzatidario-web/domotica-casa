import { useEffect, useRef, useState } from 'react'

const BORDO = 44 // la striscia in basso e' di iOS: da li' si esce dall'app o la si cambia

// Il pannello del telefono: due altezze, si trascina col dito. Su iPad e computer e' una colonna fissa (lo decide il CSS).
export default function Pannello({ testa, children }) {
  const rif = useRef(), sonda = useRef(), gesto = useRef(null), trascinato = useRef(false)
  const [su, setSu] = useState(false) // qui e non nell'app: aprendo e chiudendo non si ridisegna tutto
  const muove = (si) => rif.current.classList.toggle('muove', si)
  const stretto = () => getComputedStyle(rif.current).getPropertyValue('--trascina').trim() === '1'

  // iOS si e' preso il gesto (si sta uscendo dall'app): il pannello torna com'era
  const annulla = () => {
    gesto.current = null; trascinato.current = false
    muove(false)
    rif.current.style.transform = ''
  }
  const aperto = useRef(0) // quando un dito partito dal basso ha aperto il pannello
  useEffect(() => {
    const esce = () => {
      if (!document.hidden) return
      if (gesto.current) annulla()
      if (Date.now() - aperto.current < 2500) setSu(false)
      aperto.current = 0
    }
    document.addEventListener('visibilitychange', esce)
    return () => document.removeEventListener('visibilitychange', esce)
  }, [])

  const giu = (e) => {
    trascinato.current = false
    if (e.pointerType === 'touch' && e.clientY > innerHeight - BORDO) return
    if (e.button || !stretto() || (su && !e.target.closest('.pannello-testa'))) return
    const corsa = rif.current.offsetHeight - sonda.current.offsetHeight
    gesto.current = { y: e.clientY, x: e.clientX, parte: su ? 0 : corsa, corsa, ultimo: e.clientY, t: e.timeStamp, v: 0, ora: su ? 0 : corsa }
  }
  const muovi = (e) => {
    const g = gesto.current
    if (!g) return
    const dy = e.clientY - g.y
    if (!trascinato.current) {
      if (Math.abs(dy) < 8 || Math.abs(dy) < Math.abs(e.clientX - g.x)) return
      trascinato.current = true; muove(true)
      rif.current.setPointerCapture(e.pointerId)
    }
    g.v = (e.clientY - g.ultimo) / Math.max(1, e.timeStamp - g.t); g.ultimo = e.clientY; g.t = e.timeStamp
    let y = g.parte + dy
    if (y < 0) y = -Math.sqrt(-y) * 3 // oltre il bordo oppone resistenza
    if (y > g.corsa) y = g.corsa + Math.sqrt(y - g.corsa) * 3
    g.ora = y
    rif.current.style.transform = `translate3d(0, ${y}px, 0)`
  }
  const fine = () => {
    const g = gesto.current
    gesto.current = null
    if (!g || !trascinato.current) return
    muove(false)
    rif.current.style.transform = ''
    const apre = Math.abs(g.v) > 0.4 ? g.v < 0 : g.ora < g.corsa * (su ? 0.35 : 0.65)
    aperto.current = apre && !su && g.y > innerHeight - 110 ? Date.now() : 0
    setSu(apre)
  }
  return (
    <aside ref={rif} className={`pannello ${su ? 'aperto' : ''}`} onPointerDown={giu} onPointerMove={muovi} onPointerUp={fine} onPointerCancel={annulla}
      onClickCapture={(e) => { if (trascinato.current) { e.preventDefault(); e.stopPropagation(); trascinato.current = false } }}>
      <i ref={sonda} className="sonda" aria-hidden />
      <div className="pannello-testa">
        <button className="maniglia" aria-label={su ? 'Riduci il pannello' : 'Allarga il pannello'} aria-expanded={su} onClick={() => setSu(!su)}><i /></button>
        {testa}
      </div>
      {children}
    </aside>
  )
}
