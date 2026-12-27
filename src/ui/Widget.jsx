import { useState } from 'react'
import modello from '../widget/allarme.js.txt?raw'
import { motore, server } from '../lib/server.js'
import { Finestra } from './Base.jsx'

// Prepara lo script da incollare in Scriptable, con una chiave sua.
export default function Widget({ mostra, chiudi }) {
  const [script, setScript] = useState('')
  const [aspetta, setAspetta] = useState(false)
  const prepara = async () => {
    setAspetta(true)
    try {
      const { chiave } = await motore({ azione: 'widget-chiave' })
      setScript(modello.replace('__SERVER__', `${server.supabaseUrl}/functions/v1/scene`).replace('__CHIAVE__', chiave))
    } catch (e) { mostra({ testo: e.message }) }
    setAspetta(false)
  }
  const copia = () => navigator.clipboard.writeText(script).then(() => mostra({ testo: 'Script copiato' }), () => mostra({ testo: 'Copia non riuscita. Riprova.' }))
  return (
    <Finestra titolo="Widget per iPhone" sotto="Allarme sulla schermata Home" chiudi={chiudi}>
      <div className="pila">
        <div className="elenco">
          <div className="riga"><span>1. Installa <b>Scriptable</b> dall'App Store</span></div>
          <div className="riga"><span>2. Copia lo script qui sotto</span></div>
          <div className="riga"><span>3. In Scriptable tocca <b>+</b>, incolla e chiamalo <b>Allarme</b></span></div>
          <div className="riga"><span>4. Aggiungi il widget Scriptable alla Home e scegli lo script Allarme</span></div>
        </div>
        {script
          ? <button className="btn pieno" onClick={copia}>Copia script</button>
          : <button className="btn pieno" disabled={aspetta} onClick={prepara}>{aspetta ? 'Un momento…' : 'Prepara lo script'}</button>}
        <p className="vuoto centro">Lo script contiene la tua chiave e può spegnere l'allarme: non mandarlo a nessuno. Se lo rifai, quello di prima smette di funzionare.</p>
      </div>
    </Finestra>
  )
}
