import { useState } from 'react'
import { descrivi, euro, kwh, watt } from '../lib/casa.js'

const n = (v, d = 0) => v.toLocaleString('it-IT', { maximumFractionDigits: d })

// Misuratore dentro la presa: si legge soltanto, la corrente non la puo' togliere.
export default function Contatore({ x, energia, salva }) {
  const prezzo = energia?.prezzo, [scritto, setScritto] = useState(null) // il prezzo mentre lo si scrive
  const fissa = () => {
    const v = Number(String(scritto).replace(',', '.'))
    if (scritto !== null && v > 0 && v < 2 && v !== prezzo) salva({ ...energia, prezzo: v })
    setScritto(null)
  }
  const s = x.stato, pieno = s.maxW ?? 3840
  const riga = (nome, valore) => valore != null && <div><span>{nome}</span><span>{valore}</span></div>
  return (
    <div className="pila">
      <div className="lav-stato" aria-live="polite">
        <p className="grande">{descrivi(x)}</p>
        <p className="vuoto centro">{s.w == null ? 'Nessun dato dal misuratore.' : s.w >= 5 ? 'Sta consumando adesso' : 'A riposo'}</p>
        {s.w != null && <span className="lav-barra verde" role="progressbar" aria-label="Potenza usata" aria-valuenow={Math.round(s.w)} aria-valuemin={0} aria-valuemax={pieno}><i style={{ transform: `scaleX(${Math.min(1, s.w / pieno)})` }} /></span>}
        {s.w != null && <small className="limite">fino a {n(pieno)} W</small>}
      </div>
      <div className="trio">
        {[['Oggi', s.oggi], ['Questo mese', s.mese], ['In totale', s.totale]].map(([nome, v]) => <div key={nome}><small>{nome}</small><b>{v == null ? '-' : n(v, 2)}</b><small>kWh</small>{prezzo && v != null && <small className="spesa">{euro(v * prezzo)}</small>}</div>)}
      </div>
      <div className="elenco">
        <label><span>Prezzo al kWh</span><span className="prezzo"><input type="text" inputMode="decimal" aria-label="Prezzo al kWh in euro" placeholder="0,27" value={scritto ?? (prezzo ? String(prezzo).replace('.', ',') : '')} onChange={(e) => setScritto(e.target.value)} onBlur={fissa} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} /> €</span></label>
        {riga('Tensione', s.v != null ? `${n(s.v)} V` : null)}
        {riga('Corrente', s.a != null ? `${n(s.a, 2)} A` : null)}
        {riga('Ieri', s.ieri != null ? kwh(s.ieri) : null)}
        {riga('Avviso oltre', s.maxA != null ? `${n(s.maxA)} A${s.maxW != null ? ` · ${watt(s.maxW)}` : ''}` : null)}
        {riga('Tensione ammessa', s.minV != null && s.maxV != null ? `da ${n(s.minV)} a ${n(s.maxV)} V` : null)}
        {riga('Segnale', s.segnale != null ? `${s.segnale} dBm` : null)}
        {riga('Versione software', s.firmware)}
      </div>
      <p className="vuoto centro">Misura soltanto: non può togliere la corrente. Il prezzo comprende perdite, rete, oneri e IVA, senza le quote fisse. Le soglie si impostano in eWeLink.</p>
    </div>
  )
}
