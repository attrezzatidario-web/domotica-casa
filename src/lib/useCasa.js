import { useCallback, useEffect, useRef, useState } from 'react'
import { applica, comandiScenario, TIPI } from './casa.js'
import { collegato, invia as manda, statiVeri } from './ponte.js'
import { server } from './server.js'

const CHIAVE = 'domotica-casa-3'
const nuovoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
const memoria = {
  leggi() { try { const c = JSON.parse(localStorage.getItem(CHIAVE)); return c?.versione === 3 ? c : null } catch { return null } },
  scrivi(c) { try { c ? localStorage.setItem(CHIAVE, JSON.stringify(c)) : localStorage.removeItem(CHIAVE) } catch { /* memoria non disponibile */ } },
}

// accesso: 'attesa' | 'fuori' | 'estraneo' | 'errore' | 'dentro'
export function useCasa() {
  const [accesso, setAccesso] = useState('attesa')
  const [casa, setCasa] = useState(null)
  const [avviso, setAvviso] = useState(null)
  const ultima = useRef(null), salvata = useRef(''), orologio = useRef(), attesa = useRef(), comandato = useRef(0)
  ultima.current = casa

  const mostra = useCallback((a) => {
    clearTimeout(orologio.current)
    setAvviso(a)
    orologio.current = setTimeout(() => setAvviso(null), 6000)
  }, [])
  const ricevi = useCallback((dati) => { salvata.current = JSON.stringify(dati); setCasa(dati); memoria.scrivi(dati) }, [])

  const carica = useCallback(async () => {
    const { data, error } = await server.from('casa').select('dati').eq('id', 1).maybeSingle()
    if (error) { const c = memoria.leggi(); if (c) { salvata.current = JSON.stringify(c); setCasa(c); return setAccesso('dentro') } return setAccesso('errore') }
    if (!data) { memoria.scrivi(null); return setAccesso('estraneo') }
    ricevi(data.dati)
    setAccesso('dentro')
  }, [ricevi])

  useEffect(() => {
    const { data } = server.auth.onAuthStateChange((evento, sessione) => {
      if (!sessione) { setCasa(null); if (evento === 'SIGNED_OUT') memoria.scrivi(null); setAccesso('fuori') }
      else if (evento === 'INITIAL_SESSION' || evento === 'SIGNED_IN') setTimeout(() => ultima.current || carica(), 0)
    })
    return () => data.subscription.unsubscribe()
  }, [carica])

  // salva le modifiche per tutti i telefoni di casa
  useEffect(() => {
    if (!casa || JSON.stringify(casa) === salvata.current) return
    memoria.scrivi(casa)
    clearTimeout(attesa.current)
    attesa.current = setTimeout(async () => {
      attesa.current = null
      const testo = JSON.stringify(ultima.current)
      const { data, error } = await server.from('casa').update({ dati: ultima.current, aggiornata: new Date().toISOString() }).eq('id', 1).select('id')
      if (error || !data?.length) mostra({ testo: 'Modifica non salvata. Controlla la connessione.' })
      else salvata.current = testo
    }, 700)
  }, [casa, mostra])

  // riceve le modifiche fatte dagli altri telefoni e gli stati veri
  useEffect(() => {
    if (accesso !== 'dentro') return
    const canale = server.channel('casa').on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'casa' }, ({ new: n }) => {
      if (!attesa.current && n?.dati && JSON.stringify(n.dati) !== JSON.stringify(ultima.current)) ricevi(n.dati)
    }).subscribe()
    const controlla = async () => {
      if (document.hidden || !ultima.current) return
      const inizio = Date.now()
      if (inizio - comandato.current < 5000) return
      try { const c = await statiVeri(ultima.current.dispositivi); if (c.length && comandato.current < inizio) setCasa((x) => applica(x, c)) } catch { /* si riprova al giro dopo */ }
    }
    controlla()
    const giro = setInterval(controlla, 60000)
    document.addEventListener('visibilitychange', controlla)
    return () => { server.removeChannel(canale); clearInterval(giro); document.removeEventListener('visibilitychange', controlla) }
  }, [accesso, ricevi])

  const invia = useCallback(async (comandi) => {
    const prima = ultima.current.dispositivi
    comandato.current = Date.now()
    setCasa((c) => applica(c, comandi))
    const { falliti, errore } = await manda(comandi, prima)
    if (falliti.length) {
      setCasa((c) => applica(c, falliti.map((id) => ({ id, patch: prima.find((x) => x.id === id).stato }))))
      mostra({ testo: `Comando non riuscito. ${errore}` })
    }
  }, [mostra])

  const scenario = (s) => {
    const comandi = comandiScenario(casa, s)
    if (!comandi.length) return mostra({ testo: `${s.nome}: era già tutto a posto` })
    const prima = comandi.map(({ id }) => ({ id, patch: casa.dispositivi.find((x) => x.id === id).stato }))
    mostra({
      testo: `${s.nome}: ${comandi.length === 1 ? '1 dispositivo aggiornato' : `${comandi.length} dispositivi aggiornati`}`,
      annulla: () => { setAvviso(null); invia(prima) },
    })
    invia(comandi)
  }

  const salvaDispositivo = (x) =>
    setCasa((c) => ({
      ...c,
      dispositivi: x.id
        ? c.dispositivi.map((y) => (y.id === x.id ? { ...y, ...x, stato: x.stato && !collegato(y) && collegato(x) ? x.stato : y.tipo === x.tipo ? y.stato : { ...TIPI[x.tipo].stato } } : y))
        : [...c.dispositivi, { ...x, id: nuovoId(), stato: { ...TIPI[x.tipo].stato, ...x.stato } }],
    }))
  const eliminaDispositivo = (id) => setCasa((c) => ({ ...c, dispositivi: c.dispositivi.filter((x) => x.id !== id) }))
  const salvaStanza = (s) =>
    setCasa((c) => ({ ...c, stanze: s.id ? c.stanze.map((y) => (y.id === s.id ? { ...y, nome: s.nome } : y)) : [...c.stanze, { id: nuovoId(), nome: s.nome }] }))
  const eliminaStanza = (id) => setCasa((c) => ({ ...c, stanze: c.stanze.filter((s) => s.id !== id) }))

  const miei = casa?.dispositivi.filter((x) => x.tipo !== 'tv') ?? [], veri = miei.filter(collegato).length
  return {
    casa, accesso, avviso, mostra, carica, comanda: (id, patch) => invia([{ id, patch }]), invia, scenario,
    nota: !casa || veri === miei.length ? null : veri ? 'Alcuni dispositivi sono ancora simulati' : 'Comandi simulati, non ancora collegati',
    salvaDispositivo, eliminaDispositivo, salvaStanza, eliminaStanza,
  }
}
