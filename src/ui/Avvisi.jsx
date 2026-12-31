import { useEffect, useState } from 'react'
import { ALLE, AVVISI, DALLE } from '../../supabase/functions/voce/regole.js'
import { leggiRegole, salvaRegole, ultimeRegole } from '../lib/scene.js'
import { Segmenti } from './Base.jsx'

// Cosa dice l'Echo da solo. Le scelte stanno insieme alle scene, le applica il server.
export default function Avvisi() {
  const [regole, setRegole] = useState(ultimeRegole)
  const [errore, setErrore] = useState('')
  useEffect(() => { leggiRegole().then(setRegole, (e) => setErrore(e.message)) }, [])
  const voce = regole?.voce ?? {}
  const metti = async (cosa) => {
    const prima = regole, nuove = { ...regole, voce: { ...voce, ...cosa } }
    setRegole(nuove); setErrore('')
    try { await salvaRegole(nuove) } catch (e) { setRegole(prima); setErrore(e.message) }
  }
  return (
    <div className="alexa-pagina scorre">
      <p className="vuoto">L’Echo te lo dice in casa, oltre alla notifica sul telefono.</p>
      {errore && <p className="errore" role="alert">{errore}</p>}
      {!regole ? !errore && <p className="vuoto centro">Leggo…</p> : <>
        <div className="elenco">{AVVISI.map(([id, nome]) => (
          <label key={id}><span>{nome}</span><input type="checkbox" role="switch" className="levetta" checked={!!voce[id]} onChange={(e) => metti({ [id]: e.target.checked })} /></label>
        ))}</div>
        <Segmenti etichetta="Volume degli avvisi" voci={[['basso', 'Basso'], ['medio', 'Medio'], ['alto', 'Alto']]} scelta={voce.livello ?? 'medio'} cambia={(livello) => metti({ livello })} />
        <p className="vuoto">Solo dalle {DALLE} alle {ALLE} e con l’allarme disinserito.</p>
      </>}
    </div>
  )
}
