// Fa partire la routine di Alexa di un certo volume: il sensore finto si apre, poi si richiude per la volta dopo.
export async function chiamaEcho(db, livello, dopo) {
  const { data: s } = await db.from('smartthings').select('at,voci').eq('id', 1).single(), id = s?.voci?.[livello]
  if (!s?.at || !id) throw new Error('sensore non pronto')
  const metti = async (value) => {
    const r = await fetch(`https://api.smartthings.com/v1/virtualdevices/${id}/events`, { method: 'POST', headers: { Authorization: 'Bearer ' + s.at, 'Content-Type': 'application/json' }, body: JSON.stringify({ deviceEvents: [{ component: 'main', capability: 'contactSensor', attribute: 'contact', value }] }), signal: AbortSignal.timeout(10000) })
    if (!r.ok) throw new Error('SmartThings ' + r.status)
  }
  await metti('closed') // se un altro messaggio l'ha lasciato aperto, senza questo non scatterebbe
  await new Promise((r) => setTimeout(r, 400))
  await metti('open')
  dopo(new Promise((r) => setTimeout(r, 6000)).then(() => metti('closed')))
}
