import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Shirt, X } from 'lucide-react'
import { leggiCravatte } from '../lib/armadio.js'
import { Finestra } from './Base.jsx'

export const APP_ARMADIO = 'https://attrezzatidario-web.github.io/armadio/'

// La stanza dove sta l'armadio nella pianta.
const stanzaDi = (pianta) => {
  const m = pianta.mobili?.find((q) => q.tipo === 'armadio')
  return m && Object.keys(pianta.locali).find((k) => pianta.locali[k].pavimenti.some(([a, b, c, d]) => m.pos[0] >= a && m.pos[0] <= c && m.pos[1] >= b && m.pos[1] <= d))
}

export function useArmadio(pianta, scena, fuoco, stato) {
  const [aperto, setAperto] = useState(false)
  const [capi, setCapi] = useState(null)
  const [elenco, setElenco] = useState(false)
  const [errore, setErrore] = useState(false)
  const qui = !!fuoco && fuoco === stanzaDi(pianta)

  useEffect(() => { setAperto(false); setElenco(false) }, [fuoco, stato])

  const apri = () => {
    setAperto(true); setErrore(false)
    scena.current?.apriArmadio()
    leggiCravatte().then((v) => { setCapi(v); scena.current?.vesti(v.map((c) => c.url).filter(Boolean)) }, () => setErrore(true))
  }
  const chiudi = () => { setAperto(false); scena.current?.chiudiArmadio() }

  return {
    aperto,
    tocco: (c) => (c === 'apri' ? apri() : setElenco(true)),
    tasti: qui && (
      <div className="armadio-tasti">
        {aperto ? (
          <>
            <button className="pasticca vetro" onClick={() => setElenco(true)}>{errore ? 'Non riesco a leggere' : capi ? `Cravatte · ${capi.length}` : 'Apro…'}</button>
            <button className="tondo vetro" aria-label="Chiudi l’armadio" onClick={chiudi}><X className="ico" aria-hidden /></button>
          </>
        ) : <button className="pasticca vetro" onClick={apri}><Shirt className="ico" aria-hidden />Armadio</button>}
      </div>
    ),
    finestra: elenco && createPortal(
      <Finestra titolo="Cravatte" sotto={capi ? `${capi.length} nell’armadio` : undefined} chiudi={() => setElenco(false)} larga>
        <div className="pila">
          {errore && <p className="errore">Controlla la connessione e riapri l’armadio.</p>}
          <div className="appese">
            {capi?.map((c, i) => (
              <figure key={c.id} style={{ '--i': Math.min(i, 8) }}>
                {c.url ? <img src={c.url} alt={c.nome} /> : <span><Shirt className="ico" aria-hidden /></span>}
                <figcaption>{c.nome}</figcaption>
              </figure>
            ))}
          </div>
          <a className="btn" href={APP_ARMADIO} target="_blank" rel="noreferrer">Apri l’app Armadio</a>
        </div>
      </Finestra>, document.body),
  }
}
