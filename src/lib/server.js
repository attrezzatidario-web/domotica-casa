import { createClient } from '@supabase/supabase-js'

// Indirizzo e chiave pubblica: da soli non danno accesso a nulla, i permessi sono nel database.
export const server = createClient('https://xvoevsgrfhztmpwgeath.supabase.co', 'sb_publishable_PyHcZXoldlZpGQb8pkmPbw_Gnl9Adh3')

async function chiama(funzione, richiesta) {
  const { data, error } = await server.functions.invoke(funzione, { body: richiesta })
  if (!error) return data
  // sessione chiusa dal server (uscita fatta altrove): si torna all'accesso invece di fallire in silenzio
  if (error.context?.status === 401) {
    const esito = await server.auth.getUser()
    if ([401, 403].includes(esito.error?.status) || esito.error?.name === 'AuthSessionMissingError') await server.auth.signOut({ scope: 'local' })
  }
  const j = await error.context?.json?.().catch(() => null)
  throw new Error(j?.errore ?? 'Il server non risponde. Controlla la connessione.')
}

export const ewelink = (r) => chiama('ewelink', r)
export const tuya = (r) => chiama('tuya', r)
export const hon = (r) => chiama('hon', r)
// il Bimby si legge soltanto: qui prende la stessa forma degli altri collegamenti
export async function bimby() {
  const { cottura: c, collegato } = await chiama('bimby', { azione: 'stato' })
  const letto = { collegato, fase: c?.stato ?? 'fermo', ricetta: c?.ricetta ?? null, passo: c?.passo ?? null, finisce: c?.finisce ?? null, restano: c?.restano ?? null, temperatura: c?.temperatura ?? null, obiettivo: c?.obiettivo ?? null, messaggio: c?.messaggio ?? null, quando: c?.quando ?? null }
  return { dispositivi: [{ id: 'tm7', canali: [{ canale: '0', bimby: letto }] }] }
}
export const motore = (r) => chiama('scene', r)
export const smartthings = (r) => chiama('smartthings', r)
// la lavasciuga prende la stessa forma degli altri collegamenti
export async function lavatrice(r) {
  const { lavatrice: l } = await smartthings({ azione: 'lavatrice', subito: !!r?.subito })
  return { dispositivi: l ? [{ id: 'lavatrice', canali: [{ canale: '0', lavatrice: l.stato }], codice: l.id }] : [] }
}
export const alexa = (r) => chiama('alexa', r)
export const tv = (r) => chiama('tv', r)
