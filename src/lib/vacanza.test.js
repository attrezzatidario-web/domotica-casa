import { expect, test } from 'vitest'
import { accese, serata, tramonto } from '../../supabase/functions/scene/vacanza.js'

const luci = ['a', 'b', 'c']
const roma = (t) => new Date(t).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Rome' })

test('tramonto a Roma', () => {
  expect(roma(tramonto('2026-12-28'))).toMatch(/^16:4/)
  expect(roma(tramonto('2026-06-21'))).toMatch(/^20:[45]/)
})

test('la serata: a turno, sempre uguale nello stesso giorno, diversa il giorno dopo', () => {
  const s = serata(luci, '2026-12-28')
  expect(s).toEqual(serata(luci, '2026-12-28'))
  expect(s).not.toEqual(serata(luci, '2026-12-29'))
  expect(s.every((t, i) => !i || (t.id !== s[i - 1].id && t.da === s[i - 1].a))).toBe(true)
  expect(roma(s[0].da) >= '16:40' && roma(s[0].da) <= '17:15').toBe(true)
  expect(roma(s.at(-1).a) >= '22:40' && roma(s.at(-1).a) <= '23:30').toBe(true)
})

test('di giorno e di notte tutto spento, la sera una luce', () => {
  expect(accese(luci, Date.parse('2026-12-28T12:00:00Z'))).toEqual([])
  expect(accese(luci, Date.parse('2026-12-29T02:00:00Z'))).toEqual([])
  expect(accese(luci, Date.parse('2026-12-28T19:00:00Z'))).toHaveLength(1)
  expect(serata([], '2026-12-28')).toEqual([])
})
