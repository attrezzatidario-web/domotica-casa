import { server } from './server.js'

// Le cravatte dell'app Armadio: stesso server e stesso accesso.
const scaricate = new Map() // percorso -> indirizzo locale (ogni foto nuova ha un nome nuovo)

function foto(percorso) {
  if (!percorso) return Promise.resolve(null)
  if (!scaricate.has(percorso)) {
    const p = server.storage.from('armadio').download(percorso).then(({ data, error }) => {
      if (error) throw error
      return URL.createObjectURL(data)
    })
    p.catch(() => scaricate.delete(percorso))
    scaricate.set(percorso, p)
  }
  return scaricate.get(percorso).catch(() => null)
}

export async function leggiCravatte() {
  const { data, error } = await server.from('capi').select('id, nome, colore, foto').eq('sezione', 'cravatte').order('creato')
  if (error) throw error
  return Promise.all(data.map(async (c) => ({ ...c, url: await foto(c.foto) })))
}
