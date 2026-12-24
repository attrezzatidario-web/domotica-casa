// Il "ponte" porta i comandi ai dispositivi veri.
// Oggi e' simulato. Con Home Assistant si sostituisce solo questo file:
//   invia(comandi)      -> manda [{ id, patch }] alla casa
//   ascolta(callback)   -> riceve gli stessi oggetti quando qualcosa cambia (es. interruttore a muro)
// Le chiavi di accesso non vanno mai scritte nel codice.
export const ponte = {
  simulato: true,
  async invia() {},
  ascolta() {
    return () => {}
  },
}
