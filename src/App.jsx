import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { DoorOpen, House, LogOut, Moon, Settings2, Sun, LayoutGrid } from 'lucide-react'
import { gradi, riepilogo, SCENARI, statoStanza, TIPI } from './lib/casa.js'
import { useCasa } from './lib/useCasa.js'
import Dispositivo from './ui/Dispositivo.jsx'
import Foglio from './ui/Foglio.jsx'
import Regola from './ui/Regola.jsx'
import Gestisci, { FormDispositivo, FormStanza } from './ui/Gestisci.jsx'

const SCENE = { esco: LogOut, rientro: DoorOpen, notte: Moon, giorno: Sun }
const VISTE = [['casa', 'Casa', House], ['stanze', 'Stanze', LayoutGrid], ['gestisci', 'Gestisci', Settings2]]
const griglia = 'grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4'

function Stanza({ s, casa, apri }) {
  const { accese, chiarore, apertura, temp } = statoStanza(casa, s.id)
  return (
    <button className="rounded-2xl bg-piano p-3 text-left active:opacity-70" onClick={apri}>
      <span className="finestra block h-24" aria-hidden>
        <i style={{ opacity: chiarore && 0.35 + chiarore * 0.65 }} />
        {apertura != null && <b style={{ transform: `scaleY(${1 - apertura / 100})` }} />}
      </span>
      <span className="mt-3 flex items-baseline justify-between gap-2 px-1">
        <span className="truncate font-semibold">{s.nome}</span>
        {temp != null && <span className="text-sm tabular-nums">{gradi(temp)}</span>}
      </span>
      <span className="block px-1 pb-1 text-sm text-tenue">{accese ? (accese === 1 ? '1 luce accesa' : `${accese} luci accese`) : 'Luci spente'}</span>
    </button>
  )
}

export default function App() {
  const c = useCasa()
  const { casa } = c
  const [vista, setVista] = useState('casa')
  const [stanzaId, setStanzaId] = useState(casa.stanze[0]?.id)
  const [aperto, setAperto] = useState(null)
  const [form, setForm] = useState(null)

  const vai = (v) => { setVista(v); window.scrollTo(0, 0) }
  const stanza = casa.stanze.find((s) => s.id === stanzaId) ?? casa.stanze[0]
  const x = casa.dispositivi.find((d) => d.id === aperto)
  const nomeStanza = (id) => casa.stanze.find((s) => s.id === id)?.nome
  const preferiti = casa.dispositivi.filter((d) => d.pref)
  const qui = stanza && statoStanza(casa, stanza.id)

  return (
    <div className="mx-auto max-w-6xl md:pl-28">
      <main className="px-4 pt-[calc(24px+env(safe-area-inset-top))] pb-[calc(112px+env(safe-area-inset-bottom))] md:px-8 md:pt-10 md:pb-12">
        {vista === 'casa' && (
          <>
            <h1 className="text-3xl font-semibold tracking-tight">Casa</h1>
            <p className="mt-1 text-tenue">{riepilogo(casa)}</p>
            {c.simulato && <p className="mt-3 rounded-xl bg-incavo px-4 py-2.5 text-sm">Dati di esempio: i comandi non arrivano ancora ai dispositivi veri.</p>}

            <div className="mt-5 grid grid-cols-4 gap-2" role="group" aria-label="Scenari">
              {SCENARI.map((s) => {
                const Icona = SCENE[s.id]
                return (
                  <button key={s.id} className="flex h-20 flex-col items-center justify-center gap-2 rounded-2xl bg-piano text-sm font-medium active:bg-incavo" onClick={() => c.scenario(s)}>
                    <Icona size={22} strokeWidth={1.75} aria-hidden /> {s.nome}
                  </button>
                )
              })}
            </div>

            <h2 className="mt-8 mb-3 text-lg font-semibold">Stanze</h2>
            <div className={griglia}>
              {casa.stanze.map((s) => <Stanza key={s.id} s={s} casa={casa} apri={() => { setStanzaId(s.id); vai('stanze') }} />)}
            </div>

            {preferiti.length > 0 && (
              <>
                <h2 className="mt-8 mb-3 text-lg font-semibold">Preferiti</h2>
                <div className={griglia}>
                  {preferiti.map((d) => <Dispositivo key={d.id} x={d} stanza={nomeStanza(d.stanza)} comanda={c.comanda} apri={setAperto} />)}
                </div>
              </>
            )}
          </>
        )}

        {vista === 'stanze' && (stanza ? (
          <>
            <div className="flex min-h-11 items-center justify-between gap-3">
              <h1 className="truncate text-3xl font-semibold tracking-tight">{stanza.nome}</h1>
              {qui.accese > 0 && (
                <button className="h-11 shrink-0 rounded-xl bg-piano px-4 text-sm font-medium active:opacity-70"
                  onClick={() => c.invia(qui.luci.map((l) => ({ id: l.id, patch: { on: false } })))}>
                  Spegni luci
                </button>
              )}
            </div>
            <div className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] md:mx-0 md:px-0">
              {casa.stanze.map((s) => (
                <button key={s.id} aria-pressed={s === stanza} onClick={() => setStanzaId(s.id)}
                  className={`h-11 shrink-0 rounded-xl px-4 font-medium ${s === stanza ? 'bg-testo text-fondo' : 'bg-piano'}`}>
                  {s.nome}
                </button>
              ))}
            </div>
            {qui.suoi.length ? (
              <div className={`mt-4 ${griglia}`}>
                {qui.suoi.map((d) => <Dispositivo key={d.id} x={d} comanda={c.comanda} apri={setAperto} />)}
              </div>
            ) : (
              <p className="mt-6 text-tenue">Nessun dispositivo in questa stanza. Aggiungilo da Gestisci.</p>
            )}
          </>
        ) : (
          <p className="text-tenue">Non ci sono stanze. Creane una da Gestisci.</p>
        ))}

        {vista === 'gestisci' && <Gestisci casa={casa} modifica={setForm} />}
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-10 flex bg-piano pb-[env(safe-area-inset-bottom)] md:inset-y-0 md:right-auto md:w-28 md:flex-col md:justify-center md:gap-4" aria-label="Sezioni">
        {VISTE.map(([id, nome, Icona]) => (
          <button key={id} aria-current={vista === id ? 'page' : undefined} onClick={() => vai(id)}
            className={`flex h-16 flex-1 flex-col items-center justify-center gap-1 text-[13px] font-medium md:h-20 md:flex-none ${vista === id ? '' : 'text-tenue'}`}>
            <span className={`rounded-full px-4 py-1 transition-colors ${vista === id ? 'bg-incavo' : ''}`}><Icona size={22} strokeWidth={1.75} aria-hidden /></span>
            {nome}
          </button>
        ))}
      </nav>

      <div className="pointer-events-none fixed inset-x-4 bottom-[calc(80px+env(safe-area-inset-bottom))] z-20 flex justify-center md:bottom-8" role="status">
        <AnimatePresence>
          {c.avviso && (
            <motion.div key={c.avviso.testo} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              className="pointer-events-auto flex min-h-12 items-center gap-2 rounded-2xl bg-testo pr-2 pl-4 text-sm text-fondo">
              <span className="py-2 pr-2">{c.avviso.testo}</span>
              {c.avviso.annulla && <button className="h-11 px-3 font-semibold underline underline-offset-4" onClick={c.avviso.annulla}>Annulla</button>}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {x && (
          <Foglio key="regola" titolo={x.nome} sotto={`${nomeStanza(x.stanza)}, ${x.app}`} chiudi={() => setAperto(null)}>
            <Regola x={x} comanda={c.comanda} />
          </Foglio>
        )}
        {form?.dispositivo && (
          <Foglio key="dispositivo" titolo={form.dispositivo.id ? form.dispositivo.nome : 'Nuovo dispositivo'} sotto={form.dispositivo.id && TIPI[form.dispositivo.tipo].nome} chiudi={() => setForm(null)}>
            <FormDispositivo x={form.dispositivo} casa={casa} salva={(d) => { c.salvaDispositivo(d); setForm(null) }} elimina={(id) => { c.eliminaDispositivo(id); setForm(null) }} />
          </Foglio>
        )}
        {form?.stanza && (
          <Foglio key="stanza" titolo={form.stanza.id ? form.stanza.nome : 'Nuova stanza'} chiudi={() => setForm(null)}>
            <FormStanza s={form.stanza} casa={casa} salva={(s) => { c.salvaStanza(s); setForm(null) }} elimina={(id) => { c.eliminaStanza(id); setForm(null) }} />
          </Foglio>
        )}
      </AnimatePresence>
    </div>
  )
}
