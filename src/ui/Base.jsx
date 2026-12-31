import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'

const fermo = matchMedia('(prefers-reduced-motion: reduce)').matches

// Scelta a segmenti, con il cursore che scivola sotto la voce attiva.
export function Segmenti({ voci, scelta, cambia, etichetta, className = '' }) {
  const i = voci.findIndex(([v]) => v === scelta)
  return (
    <div className={`segmenti ${className}`} role="group" aria-label={etichetta} style={{ '--n': voci.length, '--i': i }}>
      {i >= 0 && <i aria-hidden />}
      {voci.map(([v, nome]) => <button key={nome} aria-pressed={v === scelta} onClick={() => cambia(v)}>{nome}</button>)}
    </div>
  )
}

// Finestra: dal basso sul telefono (si chiude anche tirandola giu'), al centro su iPad e computer.
export function Finestra({ titolo, sotto, chiudi, children, larga, fissa, nascosta }) {
  const rif = useRef(), velo = useRef()
  const [esce, setEsce] = useState(false)
  const via = useRef(), tiro = useRef(null)
  via.current = () => { if (esce) return; if (fermo) return chiudi(); setEsce(true); setTimeout(chiudi, 260) }

  useEffect(() => {
    if (nascosta) return
    const prima = document.activeElement
    rif.current.focus({ preventScroll: true })
    const tasto = (e) => {
      if (e.key === 'Escape') return via.current()
      if (e.key !== 'Tab') return
      const f = [...rif.current.querySelectorAll('button:not(:disabled),input,textarea,select,a[href],[tabindex="0"]')]
      const bordo = e.shiftKey ? [f[0], rif.current].includes(document.activeElement) : document.activeElement === f.at(-1)
      if (bordo) { e.preventDefault(); (e.shiftKey ? f.at(-1) : f[0]).focus() }
    }
    document.addEventListener('keydown', tasto)
    return () => { document.removeEventListener('keydown', tasto); prima?.focus?.({ preventScroll: true }) }
  }, [nascosta])

  const giu = (e) => { if (!e.target.closest('button') && matchMedia('(max-width: 699px)').matches) { tiro.current = { y: e.clientY, t: e.timeStamp }; e.currentTarget.setPointerCapture(e.pointerId) } }
  const muovi = (e) => { if (tiro.current) Object.assign(rif.current.style, { transition: 'none', transform: `translateY(${Math.max(0, e.clientY - tiro.current.y)}px)` }) }
  const su = (e) => {
    const g = tiro.current
    if (!g) return
    tiro.current = null
    const dy = e.clientY - g.y
    Object.assign(rif.current.style, { transition: '', transform: '' })
    if (dy > 110 || (dy > 30 && dy / (e.timeStamp - g.t) > 0.5)) via.current()
  }
  return (
    <div ref={velo} hidden={nascosta} className={`velo ${esce ? 'esce' : ''}`} onClick={(e) => e.target === velo.current && via.current()}>
      <div className={`foglio ${larga ? 'larga' : ''} ${fissa ? 'fissa' : ''}`} ref={rif} tabIndex={-1} role="dialog" aria-modal="true" aria-label={titolo}>
        <div className="foglio-testa" onPointerDown={giu} onPointerMove={muovi} onPointerUp={su} onPointerCancel={su}>
          <div><h3>{titolo}</h3>{sotto && <p>{sotto}</p>}</div>
          <button className="tondo piccolo" aria-label="Chiudi" onClick={() => via.current()}><X className="ico" aria-hidden /></button>
        </div>
        <div className="foglio-corpo">{children}</div>
      </div>
    </div>
  )
}
