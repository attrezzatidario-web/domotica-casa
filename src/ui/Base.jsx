import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'

const fermo = matchMedia('(prefers-reduced-motion: reduce)').matches

// Titolo del kit: le parole salgono una dopo l'altra.
export const Titolo = ({ children }) => (
  <h1 aria-label={children}>
    {children.split(' ').map((p, i) => <span key={i} aria-hidden><span className="word" style={{ '--i': i }}>{p}</span> </span>)}
  </h1>
)

// Sezione che compare scorrendo (.rv e .go del kit).
export function Sez({ come: Come = 'section', className = '', ...altro }) {
  const rif = useRef()
  const [vista, setVista] = useState(fermo)
  useEffect(() => {
    if (vista) return
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setVista(true), { threshold: 0.05 })
    io.observe(rif.current)
    const sicurezza = setTimeout(() => setVista(true), 2500)
    return () => { io.disconnect(); clearTimeout(sicurezza) }
  }, [vista])
  return <Come ref={rif} className={`${className} rv ${vista ? 'go' : ''}`} {...altro} />
}

// Numero che conta fino al valore, con la stessa curva del kit.
export function Conta({ n }) {
  const [v, setV] = useState(fermo ? n : 0)
  const da = useRef(v)
  useEffect(() => {
    if (fermo) return setV(n)
    const partenza = da.current, t0 = performance.now(), ms = partenza === 0 ? 1000 : 350
    let raf = requestAnimationFrame(function f(ora) {
      const t = Math.min(1, (ora - t0) / ms)
      da.current = t === 1 ? n : partenza + (n - partenza) * (1 - 2 ** (-10 * t))
      setV(da.current)
      if (t < 1) raf = requestAnimationFrame(f)
    })
    return () => cancelAnimationFrame(raf)
  }, [n])
  return Math.round(v)
}

// Finestra del kit: al centro sul computer, dal basso sul telefono.
export function Finestra({ titolo, sotto, chiudi, children }) {
  const rif = useRef()
  const esci = useRef(chiudi)
  esci.current = chiudi
  useEffect(() => {
    const prima = document.activeElement
    rif.current.focus()
    const tasto = (e) => {
      if (e.key === 'Escape') return esci.current()
      if (e.key !== 'Tab') return
      const f = [...rif.current.querySelectorAll('button:not(:disabled),input,select')]
      const bordo = e.shiftKey ? [f[0], rif.current].includes(document.activeElement) : document.activeElement === f.at(-1)
      if (bordo) { e.preventDefault(); (e.shiftKey ? f.at(-1) : f[0]).focus() }
    }
    document.addEventListener('keydown', tasto)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', tasto)
      document.body.style.overflow = ''
      prima?.focus?.({ preventScroll: true })
    }
  }, [])
  return (
    <div className="dlg" onClick={(e) => e.target === e.currentTarget && chiudi()}>
      <div className="box" ref={rif} tabIndex={-1} role="dialog" aria-modal="true" aria-label={titolo}>
        <div className="dc-testa">
          <div><h3>{titolo}</h3>{sotto && <p>{sotto}</p>}</div>
          <button className="dc-x" aria-label="Chiudi" onClick={chiudi}><X className="dc-ico" /></button>
        </div>
        {children}
      </div>
    </div>
  )
}
