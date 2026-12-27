import { describe, expect, it } from 'vitest'
import { alModulo, corsaValida, daModulo } from '../../supabase/functions/scene/corsa.js'

const c = { chiusa: 8, meta: 40, aperta: 90 }
describe('corsa della tapparella', () => {
  it('le tre posizioni vanno e tornano', () => {
    for (const [app, modulo] of [[0, 8], [50, 40], [100, 90]]) {
      expect(alModulo(app, c)).toBe(modulo)
      expect(daModulo(modulo, c)).toBe(app)
    }
    expect(daModulo(41, c)).toBe(50)
    expect(daModulo(0, c)).toBe(0)
    expect(daModulo(100, c)).toBe(100)
    expect(alModulo(25, c)).toBe(24)
    expect(alModulo('ferma', c)).toBe('ferma')
  })
  it('senza regolazione, o con punti a caso, non cambia nulla', () => {
    expect(alModulo(30, undefined)).toBe(30)
    expect(daModulo(30, { chiusa: 0, meta: 0, aperta: 0 })).toBe(30)
    expect(corsaValida({ chiusa: 0, meta: 100, aperta: 100 })).toBe(false)
  })
})
