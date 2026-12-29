import { useEffect, useState } from 'react'
import { tv } from './server.js'

// La TV vera e' accesa? Si chiede al server mentre l'app e' davanti agli occhi.
export default function useTv(cE) {
  const [accesa, setAccesa] = useState(false)
  useEffect(() => {
    if (!cE) return
    let vivo = true
    const leggi = async () => {
      if (document.hidden) return
      try { const r = await tv({ azione: 'leggi' }); if (vivo) setAccesa(!!(r.inLinea && r.accesa)) } catch { /* senza rete resta com'era */ }
    }
    leggi()
    const t = setInterval(leggi, 10000)
    document.addEventListener('visibilitychange', leggi)
    return () => { vivo = false; clearInterval(t); document.removeEventListener('visibilitychange', leggi) }
  }, [cE])
  return accesa
}
