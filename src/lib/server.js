import { createClient } from '@supabase/supabase-js'

// Indirizzo e chiave pubblica: da soli non danno accesso a nulla, i permessi sono nel database.
export const server = createClient('https://xvoevsgrfhztmpwgeath.supabase.co', 'sb_publishable_PyHcZXoldlZpGQb8pkmPbw_Gnl9Adh3')

async function chiama(funzione, richiesta) {
  const { data, error } = await server.functions.invoke(funzione, { body: richiesta })
  if (!error) return data
  const j = await error.context?.json?.().catch(() => null)
  throw new Error(j?.errore ?? 'Il server non risponde. Controlla la connessione.')
}

export const ewelink = (r) => chiama('ewelink', r)
export const tuya = (r) => chiama('tuya', r)
export const hon = (r) => chiama('hon', r)
export const motore = (r) => chiama('scene', r)
