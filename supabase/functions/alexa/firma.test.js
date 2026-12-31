import forge from 'node-forge'
import { expect, test } from 'vitest'
import { controlla, indirizzoValido } from './firma.js'

const { privateKey, publicKey } = forge.pki.rsa.generateKeyPair(1024)
function pem(nome) {
  const c = forge.pki.createCertificate()
  c.publicKey = publicKey; c.serialNumber = '01'
  c.validity.notBefore = new Date(Date.now() - 1e6); c.validity.notAfter = new Date(Date.now() + 1e9)
  c.setSubject([{ name: 'commonName', value: nome }]); c.setIssuer([{ name: 'commonName', value: nome }])
  c.setExtensions([{ name: 'subjectAltName', altNames: [{ type: 2, value: nome }] }])
  c.sign(privateKey, forge.md.sha256.create())
  return forge.pki.certificateToPem(c)
}
const base = 'https://s3.amazonaws.com/echo.api/'
const testo = JSON.stringify({ request: { timestamp: new Date().toISOString() }, voce: 'perché è così' })
const md = forge.md.sha256.create(); md.update(testo, 'utf8')
const firma = forge.util.encode64(privateKey.sign(md))
const rete = (nome) => async () => new Response(pem(nome))

test('una richiesta firmata da Alexa passa, tutto il resto no', async () => {
  const buona = { indirizzo: base + 'a.pem', firma, testo, forge, rete: rete('echo-api.amazon.com') }
  await expect(controlla(buona)).resolves.toBeUndefined()
  await expect(controlla({ ...buona, testo: testo.replace('così', 'cosi') })).rejects.toThrow('firma non valida')
  await expect(controlla({ ...buona, adesso: Date.now() + 200000 })).rejects.toThrow('vecchia')
  await expect(controlla({ ...buona, indirizzo: base + 'b.pem', rete: rete('altro.com') })).rejects.toThrow('non di Alexa')
  await expect(controlla({ ...buona, firma: '' })).rejects.toThrow('mancante')
})
test("il certificato si scarica solo dall'indirizzo di Amazon", () => {
  expect(indirizzoValido(base + 'x.pem')).toBe(true)
  for (const u of ['http://s3.amazonaws.com/echo.api/x', 'https://altro.com/echo.api/x', 'https://s3.amazonaws.com/EcHo.aPi/x', 'https://s3.amazonaws.com/echo.api/../x', 'https://s3.amazonaws.com:563/echo.api/x', '']) expect(indirizzoValido(u)).toBe(false)
})
