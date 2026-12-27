// Le posizioni della tapparella scelte in casa: per il modulo sono percentuali qualsiasi,
// per l'app diventano Chiusa (0), Meta' (50) e Aperta (100). Usato dall'app e dalle scene.
export const corsaValida = (c) => !!c && [c.chiusa, c.meta, c.aperta].every(Number.isFinite) && c.chiusa >= 0 && c.meta - c.chiusa >= 5 && c.aperta - c.meta >= 5 && c.aperta <= 100

const tratto = (v, a, b, da, fino) => da + ((v - a) * (fino - da)) / (b - a)

// dall'app al modulo
export function alModulo(pos, c) {
  if (pos === 'ferma' || !corsaValida(c)) return pos
  return Math.round(pos <= 50 ? tratto(pos, 0, 50, c.chiusa, c.meta) : tratto(pos, 50, 100, c.meta, c.aperta))
}

// dal modulo all'app: a un passo da una posizione salvata, e' quella
export function daModulo(v, c) {
  if (!corsaValida(c)) return v
  for (const [punto, pos] of [[c.chiusa, 0], [c.meta, 50], [c.aperta, 100]]) if (Math.abs(v - punto) <= 2) return pos
  if (v <= c.chiusa) return 0
  if (v >= c.aperta) return 100
  return Math.round(v < c.meta ? tratto(v, c.chiusa, c.meta, 0, 50) : tratto(v, c.meta, c.aperta, 50, 100))
}
