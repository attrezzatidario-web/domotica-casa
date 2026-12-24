import { useCallback, useEffect, useRef, useState } from 'react'
import { applica, comandiScenario, TIPI } from './casa.js'
import { casaEsempio } from './esempio.js'
import { ponte } from './ponte.js'

const CHIAVE = 'domotica-casa'

function leggi() {
  try {
    const c = JSON.parse(localStorage.getItem(CHIAVE))
    if (c?.versione === 1 && Array.isArray(c.stanze) && Array.isArray(c.dispositivi)) return c
  } catch { /* memoria non disponibile: si parte dall'esempio */ }
  return casaEsempio()
}

const nuovoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6)

export function useCasa() {
  const [casa, setCasa] = useState(leggi)
  const [avviso, setAvviso] = useState(null)
  const orologio = useRef()

  useEffect(() => {
    try { localStorage.setItem(CHIAVE, JSON.stringify(casa)) } catch { /* idem */ }
  }, [casa])

  const mostra = useCallback((a) => {
    clearTimeout(orologio.current)
    setAvviso(a)
    orologio.current = setTimeout(() => setAvviso(null), 6000)
  }, [])

  const invia = useCallback((comandi) => {
    setCasa((c) => applica(c, comandi))
    ponte.invia(comandi).catch(() => mostra({ testo: 'Comando non arrivato. Riprova.' }))
  }, [mostra])

  useEffect(() => ponte.ascolta((comandi) => setCasa((c) => applica(c, comandi))), [])

  const comanda = (id, patch) => invia([{ id, patch }])

  const scenario = (s) => {
    const comandi = comandiScenario(casa, s)
    if (!comandi.length) return mostra({ testo: `${s.nome}: era già tutto a posto` })
    const prima = comandi.map(({ id }) => ({ id, patch: casa.dispositivi.find((x) => x.id === id).stato }))
    invia(comandi)
    mostra({
      testo: `${s.nome}: ${comandi.length === 1 ? '1 dispositivo aggiornato' : `${comandi.length} dispositivi aggiornati`}`,
      annulla: () => { invia(prima); setAvviso(null) },
    })
  }

  const salvaDispositivo = (x) =>
    setCasa((c) => ({
      ...c,
      dispositivi: x.id
        ? c.dispositivi.map((y) => (y.id === x.id ? { ...y, ...x, stato: y.tipo === x.tipo ? y.stato : { ...TIPI[x.tipo].stato } } : y))
        : [...c.dispositivi, { ...x, id: nuovoId(), stato: { ...TIPI[x.tipo].stato } }],
    }))
  const eliminaDispositivo = (id) => setCasa((c) => ({ ...c, dispositivi: c.dispositivi.filter((x) => x.id !== id) }))
  const salvaStanza = (s) =>
    setCasa((c) => ({
      ...c,
      stanze: s.id ? c.stanze.map((y) => (y.id === s.id ? { ...y, nome: s.nome } : y)) : [...c.stanze, { id: nuovoId(), nome: s.nome }],
    }))
  const eliminaStanza = (id) => setCasa((c) => ({ ...c, stanze: c.stanze.filter((s) => s.id !== id) }))

  return { casa, avviso, simulato: ponte.simulato, comanda, invia, scenario, salvaDispositivo, eliminaDispositivo, salvaStanza, eliminaStanza }
}
