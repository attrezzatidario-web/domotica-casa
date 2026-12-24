import { useEffect, useRef } from 'react'
import { motion, useDragControls } from 'framer-motion'
import { X } from 'lucide-react'

// Pannello che sale dal basso. Si chiude trascinando, toccando fuori o con Esc.
export default function Foglio({ titolo, sotto, chiudi, children }) {
  const rif = useRef()
  const presa = useDragControls()
  useEffect(() => {
    const prima = document.activeElement
    rif.current.focus()
    const tasto = (e) => {
      if (e.key === 'Escape') return chiudi()
      if (e.key !== 'Tab') return
      const f = [...rif.current.querySelectorAll('button:not(:disabled),input,select')]
      const fuori = e.shiftKey ? document.activeElement === f[0] || document.activeElement === rif.current : document.activeElement === f.at(-1)
      if (fuori) { e.preventDefault(); (e.shiftKey ? f.at(-1) : f[0]).focus() }
    }
    document.addEventListener('keydown', tasto)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', tasto)
      document.body.style.overflow = ''
      prima?.focus?.()
    }
  }, [])
  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center sm:items-center">
      <motion.div className="absolute inset-0 bg-black/45" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={chiudi} />
      <motion.div
        ref={rif}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={titolo}
        className="relative max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-piano px-5 pb-[calc(24px+env(safe-area-inset-bottom))] outline-none sm:rounded-3xl"
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '110%' }}
        transition={{ type: 'spring', stiffness: 420, damping: 40 }}
        drag="y"
        dragListener={false}
        dragControls={presa}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.8 }}
        onDragEnd={(_, i) => (i.offset.y > 110 || i.velocity.y > 600) && chiudi()}
      >
        <div className="flex touch-none items-start justify-between gap-3 pt-5 pb-5" onPointerDown={(e) => presa.start(e)}>
          <div>
            <h2 className="text-xl font-semibold">{titolo}</h2>
            {sotto && <p className="text-sm text-tenue">{sotto}</p>}
          </div>
          <button className="-mt-1 -mr-2 grid size-11 shrink-0 place-items-center rounded-xl" aria-label="Chiudi" onPointerDown={(e) => e.stopPropagation()} onClick={chiudi}>
            <X size={22} strokeWidth={1.75} />
          </button>
        </div>
        {children}
      </motion.div>
    </div>
  )
}
