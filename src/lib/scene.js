// Scene e allarme: le regole stanno nel database, le esegue il server.
import { motore, server } from './server.js'

export const VUOTE = { scene: [], allarme: { sensori: [], sirene: [], uscita: 30, ingresso: 30 } }
export const GIORNI = ['L', 'M', 'M', 'G', 'V', 'S', 'D']
const NOMI_GIORNI = ['lun', 'mar', 'mer', 'gio', 'ven', 'sab', 'dom']

export const sensori = (casa) => casa.dispositivi.filter((x) => ['sensore', 'movimento'].includes(x.tipo) && x.ewelink)
export const comandati = (casa) => casa.dispositivi.filter((x) => (x.tuya || x.ewelink || x.hon) && ['luce', 'presa', 'tapparella', 'clima', 'sirena'].includes(x.tipo))

export const azioneNuova = (chiave, casa) => {
  if (chiave === 'notifica') return { tipo: 'notifica', testo: '' }
  if (chiave === 'inserisci' || chiave === 'disinserisci') return { tipo: 'allarme', inserito: chiave === 'inserisci' }
  const x = casa.dispositivi.find((d) => d.id === chiave)
  if (x.tipo === 'sirena') return { tipo: 'sirena', id: x.id }
  const patch = x.tipo === 'tapparella' ? { pos: 0 } : x.tipo === 'clima' ? { on: true, target: x.stato.target, modo: x.stato.modo } : { on: true }
  return { tipo: 'dispositivo', id: x.id, patch }
}

const quantiGiorni = (g) => (g.length === 7 ? 'ogni giorno' : g.map((n) => NOMI_GIORNI[n - 1]).join(', '))
export function quandoScatta(q, casa) {
  if (q.tipo === 'tasto') return 'Quando la avvii tu'
  if (q.tipo === 'orario') return `Alle ${q.ora}, ${quantiGiorni(q.giorni)}`
  const x = casa.dispositivi.find((d) => d.id === q.id)
  return !x ? 'Sensore da scegliere' : x.tipo === 'movimento' ? `Movimento: ${x.nome}` : `Si apre: ${x.nome}`
}

// cosa manca per poterla salvare
export function manca(s) {
  if (!s.nome.trim()) return 'Dai un nome alla scena'
  if (s.quando.tipo === 'orario' && (!s.quando.ora || !s.quando.giorni.length)) return 'Scegli ora e giorni'
  if (!s.azioni.length) return 'Aggiungi almeno un\'azione'
  return ''
}

export function faseAllarme(a, adesso = Date.now()) {
  if (!a || a.fase === 'spento') return { testo: 'Disinserito', acceso: false }
  if (a.fase === 'scattato') return { testo: 'Allarme scattato', acceso: true, urgente: true }
  if (a.fase === 'ingresso') return { testo: `Disinserisci: ${Math.max(0, Math.ceil((a.scade - adesso) / 1000))} s`, acceso: true, urgente: true }
  const manca = Math.ceil((a.dal - adesso) / 1000)
  return { testo: manca > 0 ? `Si inserisce tra ${manca} s` : 'Inserito', acceso: true }
}

export async function leggiRegole() {
  const { data, error } = await server.from('scene').select('dati').eq('id', 1).single()
  if (error) throw new Error('Scene non lette. Controlla la connessione.')
  return { ...VUOTE, ...data.dati }
}
export async function salvaRegole(dati) {
  const { data, error } = await server.from('scene').update({ dati }).eq('id', 1).select('id')
  if (error || !data.length) throw new Error('Modifica non salvata. Controlla la connessione.')
}

export const statoMotore = () => motore({ azione: 'stato' })
export const inserisciAllarme = (inserito) => motore({ azione: 'allarme', inserito })
export const eseguiScena = (id) => motore({ azione: 'esegui', id })

export function ascolta(aggiorna) {
  const canale = server.channel('motore').on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'motore' }, ({ new: n }) => n?.dati && aggiorna(n.dati)).subscribe()
  return () => server.removeChannel(canale)
}

export const avvisiPossibili = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
const byte = (testo) => Uint8Array.from(atob(testo.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
export async function attivaAvvisi(chiave) {
  if (!avvisiPossibili()) throw new Error('Su iPhone aggiungi prima l\'app alla schermata Home e aprila da lì.')
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('Permesso negato: attiva le notifiche di Casa nelle impostazioni del telefono.')
  const sw = await navigator.serviceWorker.ready
  const iscritto = (await sw.pushManager.getSubscription()) ?? (await sw.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: byte(chiave) }))
  const esito = await motore({ azione: 'telefono', dati: iscritto.toJSON() })
  if (!esito.inviati) throw new Error('Avviso di prova non partito. Riprova.')
}
