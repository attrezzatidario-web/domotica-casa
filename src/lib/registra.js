// Registra la voce e la prepara per Alexa: MP3 mono, 24 kHz, 48 kbps (altri formati non li riproduce).
export const MASSIMO = 60 // secondi

export async function registratore() {
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw new Error('Questo dispositivo non può registrare.')
  let flusso
  try { flusso = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }) }
  catch (e) { throw new Error(e.name === 'NotAllowedError' ? 'Consenti il microfono nelle impostazioni del telefono, poi riprova.' : 'Microfono non disponibile.') }
  const pezzi = [], r = new MediaRecorder(flusso)
  const fine = new Promise((ok) => { r.onstop = () => { flusso.getTracks().forEach((t) => t.stop()); ok(new Blob(pezzi, { type: r.mimeType })) } })
  r.ondataavailable = (e) => e.data.size && pezzi.push(e.data)
  r.start()
  return { ferma: () => { if (r.state !== 'inactive') r.stop(); return fine } }
}

export async function inMp3(blob) {
  const { Mp3Encoder } = await import('@breezystack/lamejs')
  const Contesto = window.AudioContext ?? window.webkitAudioContext, c = new Contesto()
  let audio
  try { audio = await c.decodeAudioData(await blob.arrayBuffer()) } finally { c.close() }
  const durata = Math.min(audio.duration, MASSIMO)
  if (durata < 0.4) throw new Error('Registrazione troppo breve.')
  const fuori = new OfflineAudioContext(1, Math.ceil(durata * 24000), 24000), s = fuori.createBufferSource()
  s.buffer = audio; s.connect(fuori.destination); s.start()
  const dati = (await fuori.startRendering()).getChannelData(0)
  let picco = 0
  for (const v of dati) picco = Math.max(picco, Math.abs(v))
  if (picco < 0.004) throw new Error('Non si sente nulla: controlla il microfono.')
  const forza = Math.min(8, 0.92 / picco) * 32767 // la voce arriva sempre a un livello pieno: il volume lo decide l'Echo
  const interi = Int16Array.from(dati, (v) => v * forza), e = new Mp3Encoder(1, 24000, 48), parti = []
  for (let i = 0; i < interi.length; i += 1152) parti.push(new Uint8Array(e.encodeBuffer(interi.subarray(i, i + 1152))))
  parti.push(new Uint8Array(e.flush()))
  // il disegno della voce: 34 barrette
  const N = 34, passo = Math.floor(dati.length / N), onde = Array.from({ length: N }, (_, i) => { let m = 0; for (let k = i * passo; k < (i + 1) * passo; k += 8) m = Math.max(m, Math.abs(dati[k])); return Math.max(0.12, Math.min(1, m / picco)) })
  return { mp3: new Blob(parti, { type: 'audio/mpeg' }), durata, onde }
}

export const inBase64 = (blob) => new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result.split(',')[1]); f.onerror = no; f.readAsDataURL(blob) })
