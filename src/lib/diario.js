// Diario della casa: si legge dal server; i comandi dati da qui si segnano con chi li ha dati.
import { useCallback, useEffect, useState } from 'react'
import { daControllare, parola } from '../../supabase/functions/diario/regole.js'
import { server } from './server.js'

// cosa scrivere per un comando: null se non e' cambiato nulla
export function riga(x, prima, dopo) {
  const p = parola(x, dopo)
  if (!p) return null
  const piu = dopo.on && x.tipo === 'luce' && dopo.lum != null && (dopo.lum !== prima.lum || !prima.on) ? ` · ${dopo.lum}%` : dopo.on && x.tipo === 'clima' && dopo.modo !== 'Aria' ? ` · ${dopo.target}°` : ''
  const cambia = p !== parola(x, prima) || ['lum', 'target', 'modo'].some((k) => dopo.on && dopo[k] !== prima[k])
  return cambia ? { tipo: x.tipo, nome: x.nome, testo: p + piu, dispositivo: x.id } : null
}

// trascinando arrivano tanti comandi: si scrive solo dove ci si ferma
const inAttesa = new Map()
export function segna(x, dopo) {
  const a = inAttesa.get(x.id) ?? { prima: x.stato }
  clearTimeout(a.t)
  a.t = setTimeout(() => { inAttesa.delete(x.id); const r = riga(x, a.prima, dopo); if (r) scrivi(r) }, 2000)
  inAttesa.set(x.id, a)
}
export const scrivi = (r) => server.from('eventi').insert(r).then(() => {}, () => {})

export async function leggiDiario({ prima, tipi, quanti = 60 } = {}) {
  let q = server.from('eventi').select('id,t,tipo,nome,testo,chi').order('t', { ascending: false }).order('id', { ascending: false }).limit(quanti)
  if (prima) q = q.lt('t', prima)
  if (tipi) q = q.in('tipo', tipi)
  const { data, error } = await q
  if (error) throw new Error('Diario non letto. Controlla la connessione.')
  return data
}

// apparecchi che tacciono o con la batteria scarica, come li vede il server
export function useGuasti(dispositivi) {
  const [stato, setStato] = useState(null)
  const leggi = useCallback(() => { if (!document.hidden) server.from('sguardo').select('dati->guardia').eq('id', 1).maybeSingle().then(({ data }) => data && setStato(data.guardia ?? {}), () => {}) }, [])
  useEffect(() => {
    leggi()
    const t = setInterval(leggi, 120000)
    document.addEventListener('visibilitychange', leggi)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', leggi) }
  }, [leggi])
  return stato && daControllare(stato, dispositivi, Date.now())
}
