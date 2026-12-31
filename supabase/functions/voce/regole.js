// Avvisi detti dall'Echo: quando parlare e quando stare zitti. Funzioni pure, usate dal server e dall'app.
export const AVVISI = [['bucato', 'Bucato pronto'], ['detersivo', 'Detersivo in esaurimento'], ['pioggia', 'Pioggia con finestre aperte']]
export const DALLE = 8, ALLE = 22

// voce = scelte fatte nell'app; fase = stato dell'allarme; ora = ora di Roma (0-23)
export function siDice({ voce, tipo, fase, ora }) {
  if (!AVVISI.some(([t]) => t === tipo) || !voce?.[tipo]) return 'spento'
  if (ora < DALLE || ora >= ALLE) return 'di notte no'
  if (fase !== 'spento') return 'in casa non c\'è nessuno' // con l'allarme inserito parlerebbe al vuoto
  return 'si'
}
