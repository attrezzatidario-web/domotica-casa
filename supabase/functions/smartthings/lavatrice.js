// La lavasciuga raccontata in poche voci: usata dal server e dall'app. Funzioni pure.
const leggi = (s, capacita, voce) => s?.[capacita]?.[voce]?.value ?? null
const LIVELLI = ['normal', 'less', 'empty']

export function leggiLavatrice(s, online) {
  const st = 'samsungce.washerOperatingState', flessibile = leggi(s, 'samsungce.flexibleAutoDispenseDetergent', 'type') ?? ''
  const livello = (c) => { const v = leggi(s, c, 'remainingAmount'); return LIVELLI.includes(v) ? v : null }
  const fine = Date.parse(leggi(s, 'washerOperatingState', 'completionTime'))
  const macchina = leggi(s, st, 'operatingState') ?? { run: 'running', pause: 'paused', stop: 'ready' }[leggi(s, 'washerOperatingState', 'machineState')] ?? null
  const energia = leggi(s, 'powerConsumptionReport', 'powerConsumption')?.energy, acqua = leggi(s, 'samsungce.waterConsumptionReport', 'waterConsumption')?.cumulativeAmount
  return { // attenzione: "litri" arriva in millilitri, si divide a schermo
    fuori: !online, macchina, fase: leggi(s, st, 'washerJobState'), progresso: leggi(s, st, 'progress'),
    finisce: macchina === 'ready' || Number.isNaN(fine) ? null : Math.round(fine / 60000) * 60000, // al minuto
    remoto: String(leggi(s, 'remoteControlStatus', 'remoteControlEnabled')) === 'true',
    programma: String(leggi(s, 'samsungce.washerCycle', 'washerCycle') ?? '').split('_').pop() || null,
    gradi: leggi(s, 'custom.washerWaterTemperature', 'washerWaterTemperature'), giri: leggi(s, 'custom.washerSpinLevel', 'washerSpinLevel'),
    risciacqui: leggi(s, 'custom.washerRinseCycles', 'washerRinseCycles'), asciuga: leggi(s, 'custom.dryerDryLevel', 'dryerDryLevel'),
    detersivo: livello('samsungce.autoDispenseDetergent'),
    // la seconda vaschetta puo' contenere ammorbidente o un altro detersivo: lo si sceglie sulla macchina
    seconda: livello('samsungce.flexibleAutoDispenseDetergent'), secondaTipo: /softener/i.test(flessibile) || !flessibile ? 'Ammorbidente' : 'Secondo detersivo',
    blocco: leggi(s, 'samsungce.kidsLock', 'lockState') === 'locked',
    wh: energia > 0 ? energia : null, litri: acqua > 0 ? Math.round(acqua) : null,
  }
}

const FASI = { weightSensing: 'Pesa il bucato', laundrySensing: 'Controlla il bucato', soilLevelSensing: 'Controlla lo sporco', preWash: 'Prelavaggio', wash: 'Lavaggio', aIWash: 'Lavaggio', rinse: 'Risciacquo', aIRinse: 'Risciacquo', spin: 'Centrifuga', aISpin: 'Centrifuga', waitingToDry: 'Tra poco asciuga', drying: 'Asciugatura', aIDrying: 'Asciugatura', cooling: 'Raffreddamento', airWash: 'Rinfresca con aria', delayWash: 'Partenza ritardata', drumCleaning: 'Pulizia cestello', dispenserCleaning: 'Pulizia vaschetta', cleaningCondenser: 'Pulizia condensatore', sanitizing: 'Igienizza', freezeProtection: 'Antigelo', internalCare: 'Pulizia interna', removingSuds: 'Toglie la schiuma', finished: 'Finito' }
export const nomeFase = (f) => FASI[f] ?? null

// SmartThings da' solo una sigla: qui solo quelli confermati, gli altri restano con la sigla
const PROGRAMMI = { '1B': 'Cotone', '1C': 'Eco 40-60', '1D': 'Super rapido', 27: 'Risciacquo e centrifuga' }
export const nomeProgramma = (p) => (p ? PROGRAMMI[p] ?? `Programma ${p}` : null)
export const nomeLivello = (l) => ({ normal: 'A posto', less: 'Sta finendo', empty: 'Vuoto' })[l] ?? 'Non comunicato'

// lavora davvero? un ciclo finito da mezz'ora senza notizie non resta acceso per sempre
export const lavora = (s, ora = Date.now()) => !s.fuori && (s.macchina === 'paused' || (s.macchina === 'running' && (!s.finisce || ora < s.finisce + 30 * 60000)))
export const minuti = (s, ora = Date.now()) => (s.finisce ? Math.max(0, Math.ceil((s.finisce - ora) / 60000)) : null)

export function comandoLavatrice(c) {
  return ['start', 'pause', 'resume', 'cancel'].includes(c) ? { component: 'main', capability: 'samsungce.washerOperatingState', command: c, arguments: [] } : null
}

// cosa dire sul telefono passando da uno stato all'altro
export function avvisi(prima, dopo, ora) {
  if (!prima || dopo.fuori) return []
  const lista = [], inCorso = ['running', 'paused'].includes(prima.macchina)
  // fermata a meta' da qualcuno: non e' un bucato pronto
  if (inCorso && dopo.macchina === 'ready' && (dopo.fase === 'finished' || !prima.finisce || prima.finisce - ora < 6 * 60000)) lista.push(['Lavasciuga', 'Il bucato è pronto'])
  for (const [k, nome] of [['detersivo', 'Detersivo'], ['seconda', dopo.secondaTipo]]) {
    if (dopo[k] === prima[k]) continue
    if (dopo[k] === 'empty') lista.push([nome, 'La vaschetta è vuota'])
    else if (dopo[k] === 'less' && prima[k] === 'normal') lista.push([nome, 'Sta finendo: riempi la vaschetta'])
  }
  return lista
}
// quanto spesso guardarla quando nessuno ha l'app aperta: ogni minuto se lavora, ogni 5 da ferma
export const daLeggere = (s, letta, ora) => !letta || ora - letta > (s && lavora(s, ora) ? 50000 : 290000)
