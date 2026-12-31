// Controlla che la richiesta arrivi davvero da Alexa: certificato di Amazon, firma del testo e ora recente.
const certificati = new Map()

export function indirizzoValido(u) {
  try {
    const { protocol, hostname, port, pathname } = new URL(u)
    return protocol === 'https:' && hostname.toLowerCase() === 's3.amazonaws.com' && (!port || port === '443') && pathname.startsWith('/echo.api/')
  } catch { return false }
}

const byte = (binario) => Uint8Array.from(binario, (c) => c.charCodeAt(0))

export async function controlla({ indirizzo, firma, testo, forge, rete = fetch, adesso = Date.now() }) {
  if (!indirizzoValido(indirizzo)) throw new Error('indirizzo del certificato non valido')
  if (!firma) throw new Error('firma mancante')
  const quando = Date.parse(JSON.parse(testo).request?.timestamp)
  if (!(Math.abs(adesso - quando) <= 150000)) throw new Error('richiesta vecchia')
  let c = certificati.get(indirizzo)
  if (!c) {
    const r = await rete(new URL(indirizzo).href)
    if (!r.ok) throw new Error('certificato non scaricato')
    const x = forge.pki.certificateFromPem(await r.text())
    if (!x.getExtension('subjectAltName')?.altNames.some((n) => n.value === 'echo-api.amazon.com')) throw new Error('certificato non di Alexa')
    const spki = byte(forge.asn1.toDer(forge.pki.publicKeyToAsn1(x.publicKey)).getBytes())
    c = { da: x.validity.notBefore.getTime(), a: x.validity.notAfter.getTime(), chiave: await crypto.subtle.importKey('spki', spki, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']) }
    certificati.set(indirizzo, c)
  }
  if (adesso < c.da || adesso > c.a) throw new Error('certificato scaduto')
  if (!await crypto.subtle.verify('RSASSA-PKCS1-v1_5', c.chiave, byte(atob(firma)), new TextEncoder().encode(testo))) throw new Error('firma non valida')
}
