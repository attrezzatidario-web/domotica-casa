import { expect, test } from 'vitest'
import { ATTESA, leggiAudio, pronuncia, pulisci, statoDi } from './messaggi.js'

test('il testo non puo\' rompere cio\' che Alexa pronuncia', () => {
  expect(pulisci('  ciao\n\tmondo ')).toBe('ciao mondo')
  expect(pulisci('a'.repeat(400))).toHaveLength(300)
  expect(pulisci(null)).toBe('')
  const r = pronuncia([{ testo: 'pane & <latte>' }, { audio: 'https://x/a.mp3?t=1&f=2' }]).response
  expect(r.outputSpeech.ssml).toBe('<speak><break time="600ms"/><p>pane &amp; &lt;latte&gt;</p><break time="700ms"/><audio src="https://x/a.mp3?t=1&amp;f=2"/></speak>')
  expect(r.shouldEndSession).toBe(true)
})
test('si accettano solo MP3', () => {
  const mp3 = (a, b) => btoa(String.fromCharCode(a, b, ...Array(1000).fill(7)))
  expect(leggiAudio(mp3(0xff, 0xf3))).toHaveLength(1002)
  expect(leggiAudio(mp3(0x00, 0x20))).toBeNull()
  expect(leggiAudio('<script>')).toBeNull()
})
test('un messaggio non detto scade', () => {
  const t = '2026-12-31T20:00:00Z', ora = Date.parse(t)
  expect([statoDi({ t }, ora + 1000), statoDi({ t }, ora + ATTESA + 1), statoDi({ t, detto: t }, ora + 1e9), statoDi({ t, errore: 'x' }, ora)]).toEqual(['attesa', 'perso', 'detto', 'errore'])
})
