// Casa senza internet o corrente: dedotto dagli apparecchi eWeLink. Funzioni pure.
export type Rete = { dal?: number; avvisato?: boolean }
export const DOPO = 3 * 60000 // si avvisa solo se manca da un po'

// null = non si puo' dire. Serve che siano TUTTI muti, e almeno due
export function casaMuta(letti: { online?: boolean }[] | null) {
  if (!letti || letti.length < 2) return null
  return letti.every((x) => x.online === false)
}

export function segui(st: Rete, muta: boolean | null, adesso: number): { stato: Rete; avvisa: 'manca' | 'tornata' | null } {
  if (muta === null) return { stato: st, avvisa: null }
  if (!muta) return { stato: {}, avvisa: st.avvisato ? 'tornata' : null }
  const dal = st.dal ?? adesso
  if (!st.avvisato && adesso - dal >= DOPO) return { stato: { dal, avvisato: true }, avvisa: 'manca' }
  return { stato: { ...st, dal }, avvisa: null }
}
