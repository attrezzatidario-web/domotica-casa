import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { TIPI } from './lib/casa.js'
test('ogni tipo di dispositivo ha un colore, altrimenti la sua icona sparisce quando e\' acceso', () => {
  const css = readFileSync(new URL('./casa.css', import.meta.url), 'utf8')
  expect(Object.keys(TIPI).filter((t) => !new RegExp(`\\.t-${t}[^{}]*\\{[^}]*--tinta:`).test(css))).toEqual([])
})
