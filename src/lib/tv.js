// Telecomando della TV Samsung direttamente dal Wi-Fi di casa, senza servizi a pagamento.
export const indirizzoTv = (ip, gettone) =>
  `wss://${ip}:8002/api/v2/channels/samsung.remote.control?name=${btoa('Casa di Dario')}${gettone ? `&token=${gettone}` : ''}`

export const tasto = (chiave) => JSON.stringify({ method: 'ms.remote.control', params: { Cmd: 'Click', DataOfCmd: chiave, Option: 'false', TypeOfRemote: 'SendRemoteKey' } })

// Solo indirizzi di casa: l'app non parla con nient'altro.
export const ipDiCasa = (ip) => /^(192\.168|10\.\d{1,3}|172\.(1[6-9]|2\d|3[01]))(\.\d{1,3}){2}$/.test(ip)

export function collegaTv(ip, gettone, { stato, chiave }) {
  let ws
  try { ws = new WebSocket(indirizzoTv(ip, gettone)) } catch { stato('no'); return { invia: () => false, chiudi() {} } }
  let chiuso = false
  const fine = (s) => { if (!chiuso) stato(s) }
  const attesa = setTimeout(() => { fine('no'); ws.close() }, 30000) // il tempo di premere "Consenti" sulla TV
  ws.onmessage = (e) => {
    let m
    try { m = JSON.parse(e.data) } catch { return }
    if (m.event === 'ms.channel.connect') { clearTimeout(attesa); if (m.data?.token) chiave(String(m.data.token)); fine('pronta') }
    if (m.event === 'ms.channel.unauthorized') { clearTimeout(attesa); fine('negata') }
  }
  ws.onclose = () => { clearTimeout(attesa); fine('no') }
  return {
    invia: (k) => (ws.readyState === 1 ? (ws.send(tasto(k)), true) : false),
    chiudi() { chiuso = true; clearTimeout(attesa); ws.close() },
  }
}
