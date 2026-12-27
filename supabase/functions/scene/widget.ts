// Widget dell'iPhone: cosa mostrare. Funzioni pure, senza rete.
// deno-lint-ignore no-explicit-any
export function riassunto(dispositivi: any[], scelti: string[], letti: any[] | null) {
  return dispositivi.filter((x) => x.tipo === 'sensore' && x.ewelink).map((x) => {
    const l = letti?.find((v) => v.id === x.ewelink.id)
    const c = l?.canali?.find((v: { canale: string }) => v.canale === x.ewelink.canale) ?? l?.canali?.[0]
    // aperto = null: non si sa. Mai darlo per chiuso.
    return { nome: x.nome as string, aperto: l && l.online !== false && typeof c?.aperto === 'boolean' ? (c.aperto as boolean) : null, controllato: scelti.includes(x.id) }
  })
}
export async function impronta(chiave: string) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(chiave))
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('')
}
