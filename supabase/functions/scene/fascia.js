// Fascia di orari e giorni di una scena: { dalle, alle, giorni, tranne }. Ora di Roma.
// Con "tranne" la scena vale sempre fuorche' li' dentro. Usata dal server e dall'app.
const quando = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' })

function dentro({ dalle, alle, giorni }, adesso) {
  const p = Object.fromEntries(quando.formatToParts(adesso).map((x) => [x.type, x.value]))
  const ora = `${p.hour}:${p.minute}`, oggi = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(p.weekday) + 1
  if (dalle === alle) return giorni.includes(oggi) // tutto il giorno
  if (dalle < alle) return giorni.includes(oggi) && ora >= dalle && ora < alle
  // passa la mezzanotte: il giorno che conta e' quello in cui comincia
  return (giorni.includes(oggi) && ora >= dalle) || (giorni.includes(oggi === 1 ? 7 : oggi - 1) && ora < alle)
}

export const inFascia = (f, adesso) => !f || dentro(f, adesso) !== !!f.tranne
