// L'app aperta si aggiorna da sola: cerca la versione nuova quando la si guarda e ogni 5 minuti,
// poi si ricarica solo se nessuno la sta usando (niente finestre aperte, nessun tocco da qualche secondo).
export function aggiornaDaSola({ quiete = 6000, ogni = 300000 } = {}) {
  const sw = navigator.serviceWorker
  if (!sw) return
  let tocco = Date.now(), pronta = false
  const aveva = !!sw.controller // la prima installazione non e' un aggiornamento
  for (const e of ['pointerdown', 'pointermove', 'keydown', 'wheel']) addEventListener(e, () => { tocco = Date.now() }, { passive: true, capture: true })
  const prova = () => {
    if (!pronta) return
    const scrive = document.activeElement?.matches?.('input, textarea, select'), libera = !document.querySelector('.velo, dialog[open]') && !scrive
    if (Date.now() - tocco > quiete && libera) location.reload(); else setTimeout(prova, 1500)
  }
  sw.addEventListener('controllerchange', () => { if (aveva && !pronta) { pronta = true; prova() } })
  const cerca = () => { if (!document.hidden) sw.getRegistration().then((r) => r?.update()).catch(() => {}) }
  document.addEventListener('visibilitychange', cerca)
  setInterval(cerca, ogni)
}
