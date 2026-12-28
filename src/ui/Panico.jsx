import { useEffect, useRef, useState } from 'react'
import { Siren } from 'lucide-react'

export const TIENI = 1200 // ms: un tocco per sbaglio non deve far suonare la casa

export default function Panico({ parte, avvisa }) {
  const [premuto, setPremuto] = useState(false)
  const timer = useRef(null)
  const molla = () => { clearTimeout(timer.current); const era = timer.current; timer.current = null; setPremuto(false); return era }
  const premi = () => {
    if (timer.current) return
    setPremuto(true)
    timer.current = setTimeout(() => { timer.current = null; setPremuto(false); navigator.vibrate?.(200); parte() }, TIENI)
  }
  const lascia = () => { if (molla()) avvisa('Tieni premuto per il panico') }
  useEffect(() => () => clearTimeout(timer.current), [])
  const tasto = (e) => e.key === 'Enter' || e.key === ' '
  return (
    <button className={`panico ${premuto ? 'premuto' : ''}`} style={{ '--tieni': `${TIENI}ms` }} aria-label="Panico: tieni premuto"
      onPointerDown={(e) => { if (!e.button) premi() }} onPointerUp={lascia} onPointerLeave={molla} onPointerCancel={molla}
      onKeyDown={(e) => { if (tasto(e)) { e.preventDefault(); premi() } }} onKeyUp={(e) => { if (tasto(e)) lascia() }} onBlur={molla}
      onContextMenu={(e) => e.preventDefault()}>
      <Siren className="ico" aria-hidden />
    </button>
  )
}
