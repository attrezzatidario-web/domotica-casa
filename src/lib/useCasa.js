import { useCallback, useEffect, useRef, useState } from 'react'
import { daModulo } from '../../supabase/functions/scene/corsa.js'
import { applica, comandiScenario, TIPI } from './casa.js'
import { collegato, ferma as fermaVera, invia as manda, prova as provaVera, statiVeri } from './ponte.js'
import { segna } from './diario.js'
import { server } from './server.js'
import { creaSincronia } from './sincronia.js'

const CHIAVE = 'domotica-casa-3'
const nuovoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
const leggiCasa = async () => {
  const { data, error } = await server.from('casa').select('dati, aggiornata').eq('id', 1).maybeSingle()
  return { dati: data?.dati, versione: data?.aggiornata, error }
}
const memoria = {
  leggi() { try { const c = JSON.parse(localStorage.getItem(CHIAVE)); return c?.versione === 3 ? c : null } catch { return null } },
  scrivi(c) { try { c ? localStorage.setItem(CHIAVE, JSON.stringify(c)) : localStorage.removeItem(CHIAVE) } catch { /* memoria non disponibile */ } },
}

// accesso: 'attesa' | 'fuori' | 'estraneo' | 'errore' | 'dentro'
export function useCasa() {
  const [, batti] = useState(0)
  const [accesso, setAccesso] = useState('attesa')
  const [casa, setCasa] = useState(null)
  const [avviso, setAvviso] = useState(null)
  const ultima = useRef(null), sinc = useRef(null), orologio = useRef(), attesa = useRef(), comandato = useRef(0)
  ultima.current = casa
  sinc.current ??= creaSincronia({
    leggi: async () => { const r = await leggiCasa(); return r.error || !r.dati ? null : r },
    scrivi: async (dati, nuova, conosciuta) => {
      const { data, error } = await server.from('casa').update({ dati, aggiornata: nuova }).eq('id', 1).eq('aggiornata', conosciuta).select('aggiornata')
      if (error) throw error
      return data[0]?.aggiornata ?? null
    },
    attuale: () => ultima.current, imposta: setCasa,
  })

  const mostra = useCallback((a) => {
    clearTimeout(orologio.current)
    setAvviso(a)
    orologio.current = setTimeout(() => setAvviso(null), 6000)
  }, [])

  const carica = useCallback(async () => {
    const { dati, versione, error } = await leggiCasa()
    if (error) { const c = memoria.leggi(); if (c) { sinc.current.parti(c); setCasa(c); return setAccesso('dentro') } return setAccesso('errore') }
    if (!dati) { memoria.scrivi(null); return setAccesso('estraneo') }
    sinc.current.parti(dati, versione); setCasa(dati)
    setAccesso('dentro')
  }, [])

  useEffect(() => {
    const { data } = server.auth.onAuthStateChange((evento, sessione) => {
      if (!sessione) { setCasa(null); if (evento === 'SIGNED_OUT') memoria.scrivi(null); setAccesso('fuori') }
      else if (evento === 'INITIAL_SESSION' || evento === 'SIGNED_IN') setTimeout(() => ultima.current || carica(), 0)
    })
    return () => data.subscription.unsubscribe()
  }, [carica])

  // salva le modifiche per tutti i telefoni di casa
  useEffect(() => {
    if (!casa) return
    memoria.scrivi(casa)
    if (!sinc.current.daSalvare(casa)) return
    clearTimeout(attesa.current)
    attesa.current = setTimeout(async () => {
      if (!(await sinc.current.salva().catch(() => false))) mostra({ testo: 'Modifica non salvata. Controlla la connessione.' })
    }, 700)
  }, [casa, mostra])

  // riceve le modifiche fatte dagli altri telefoni e gli stati veri; tornando sull'app si rilegge tutto
  useEffect(() => {
    if (accesso !== 'dentro') return
    const canale = server.channel('casa').on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'casa' }, ({ new: n }) => {
      if (n?.dati) sinc.current.arriva(n.dati, n.aggiornata)
    }).subscribe()
    const torna = () => { if (!document.hidden && ultima.current) sinc.current.rileggi().catch(() => {}) }
    const controlla = async () => {
      if (document.hidden || !ultima.current) return
      const inizio = Date.now()
      if (inizio - comandato.current < 5000) return
      try { const c = await statiVeri(ultima.current.dispositivi); if (c.length && comandato.current < inizio) setCasa((x) => applica(x, c)) } catch { /* si riprova al giro dopo */ }
    }
    controlla()
    const giro = setInterval(controlla, 60000)
    // il Bimby cambia in fretta: si guarda ogni 10 secondi, e mentre cucina si aggiornano i minuti
    const cucina = setInterval(async () => {
      const suoi = !document.hidden && ultima.current?.dispositivi.filter((x) => x.bimby || ((x.smartthings || x.tipo === 'contatore') && attivo(x)))
      if (!suoi?.length) return
      try { const c = await statiVeri(suoi); if (c.length) setCasa((x) => applica(x, c)) } catch { /* si riprova al giro dopo */ }
      if (suoi.some((x) => attivo(x))) batti((n) => n + 1)
    }, 10000)
    document.addEventListener('visibilitychange', controlla)
    document.addEventListener('visibilitychange', torna)
    return () => { server.removeChannel(canale); clearInterval(giro); clearInterval(cucina); document.removeEventListener('visibilitychange', controlla); document.removeEventListener('visibilitychange', torna) }
  }, [accesso])

  const invia = useCallback(async (comandi) => {
    const prima = ultima.current.dispositivi
    comandato.current = Date.now()
    setCasa((c) => applica(c, comandi))
    const { falliti, errore } = await manda(comandi, prima)
    for (const { id, patch } of comandi) { const x = prima.find((y) => y.id === id); if (x && collegato(x) && !falliti.includes(id)) segna(x, { ...x.stato, ...patch }) }
    if (falliti.length) {
      setCasa((c) => applica(c, falliti.map((id) => ({ id, patch: prima.find((x) => x.id === id).stato }))))
      mostra({ testo: `Comando non riuscito. ${errore}` })
    }
  }, [mostra])

  const zitta = useRef()
  const prova = async (x, suona) => {
    try {
      await provaVera(x, suona)
      // la lettura dei sensori passa ogni minuto: la prova si vede subito in casa
      const mostraSuono = (si) => setCasa((c) => applica(c, [{ id: x.id, patch: { suona: si } }]))
      mostraSuono(suona)
      clearTimeout(zitta.current)
      if (suona) zitta.current = setTimeout(() => mostraSuono(false), x.stato.impostazioni.durata * 1000)
      return true
    } catch (e) { mostra({ testo: `Comando non riuscito. ${e.message}` }); return false }
  }

  const ferma = async (x) => {
    comandato.current = Date.now()
    try {
      await fermaVera(x)
      await new Promise((r) => setTimeout(r, 2500))
      const c = await statiVeri(ultima.current.dispositivi)
      if (c.length) setCasa((y) => applica(y, c))
    } catch (e) { mostra({ testo: `Comando non riuscito. ${e.message}` }) }
  }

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
  // posizioni della tapparella: 'letta' e' dove il modulo si trova adesso
  const regolaCorsa = (id, corsa, letta) =>
    setCasa((c) => ({ ...c, dispositivi: c.dispositivi.map((y) => (y.id === id ? { ...y, corsa, stato: letta === undefined ? y.stato : { ...y.stato, pos: daModulo(letta, corsa) } } : y)) }))
  const eliminaDispositivo = (id) => setCasa((c) => ({ ...c, dispositivi: c.dispositivi.filter((x) => x.id !== id) }))
  const salvaStanza = (s) =>
    setCasa((c) => ({ ...c, stanze: s.id ? c.stanze.map((y) => (y.id === s.id ? { ...y, nome: s.nome } : y)) : [...c.stanze, { id: nuovoId(), nome: s.nome }] }))
  const salvaMeteo = (meteo) => setCasa((c) => ({ ...c, meteo }))
  const salvaEnergia = (energia) => setCasa((c) => ({ ...c, energia }))
  const eliminaStanza = (id) => setCasa((c) => ({ ...c, stanze: c.stanze.filter((s) => s.id !== id) }))

  const miei = casa?.dispositivi.filter((x) => x.tipo !== 'tv') ?? [], veri = miei.filter(collegato).length
  return {
    casa, accesso, avviso, mostra, carica, comanda: (id, patch) => invia([{ id, patch }]), ferma, prova, invia, scenario,
    nota: !casa || veri === miei.length ? null : veri ? 'Alcuni dispositivi sono ancora simulati' : 'Comandi simulati, non ancora collegati',
    salvaDispositivo, salvaMeteo, salvaEnergia, regolaCorsa, eliminaDispositivo, salvaStanza, eliminaStanza,
  }
}
