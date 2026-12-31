// Messaggi dall'app all'Echo. L'app li lascia qui, un sensore finto fa partire la routine di Alexa,
// la routine apre la skill e la skill pronuncia cio' che trova in attesa.
export const LIVELLI = ['basso', 'medio', 'alto']
export const ATTESA = 90000 // dopo un minuto e mezzo un messaggio non detto e' perso: non deve saltare fuori ore dopo

export const pulisci = (t) => (typeof t === 'string' ? t.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300) : '')

// un MP3 vero e non troppo grande (60 secondi a 48 kbps sono circa 360 kB)
export function leggiAudio(base64) {
  if (typeof base64 !== 'string' || base64.length < 1000 || base64.length > 900000 || !/^[A-Za-z0-9+/]+=*$/.test(base64)) return null
  const b = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
  return b[0] === 0xff && (b[1] & 0xe0) === 0xe0 ? b : null
}

const protetto = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

// voci = [{ testo } | { audio: indirizzo }]; la pausa iniziale lascia il tempo di cambiare volume
export function pronuncia(voci) {
  const ssml = voci.map((v) => (v.audio ? `<audio src="${protetto(v.audio)}"/>` : `<p>${protetto(v.testo)}</p>`)).join('<break time="700ms"/>')
  const scritto = voci.map((v) => v.testo ?? 'Messaggio vocale').join('\n')
  return {
    version: '1.0', sessionAttributes: {},
    response: { outputSpeech: { type: 'SSML', ssml: `<speak><break time="600ms"/>${ssml}</speak>` }, card: { type: 'Simple', title: 'Messaggio da casa', content: scritto }, shouldEndSession: true },
  }
}

export const statoDi = (m, ora) => (m.errore ? 'errore' : m.detto ? 'detto' : ora - Date.parse(m.t) > ATTESA ? 'perso' : 'attesa')
