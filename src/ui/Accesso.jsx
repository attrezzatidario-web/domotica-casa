import { useState } from 'react'
import { server } from '../lib/server.js'
import { Titolo } from './Base.jsx'

export default function Accesso({ logo, stato, riprova }) {
  const [errore, setErrore] = useState('')
  const [attesa, setAttesa] = useState(false)
  async function entra(e) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setAttesa(true); setErrore('')
    const { error } = await server.auth.signInWithPassword({ email: f.get('email').trim(), password: f.get('password') })
    setAttesa(false)
    if (error) setErrore(error.code === 'invalid_credentials' ? 'Email o password non corretta.' : 'Accesso non riuscito. Controlla la connessione e riprova.')
  }
  const chiuso = stato === 'estraneo' || stato === 'errore'
  return (
    <div className="window dc-accesso">
      <main>
        <img src={logo} alt="" width="72" height="72" />
        <Titolo>Casa</Titolo>
        {stato === 'attesa' ? <div className="busy-in" role="status">Apro la casa…</div> : chiuso ? (
          <div className="card">
            <p>{stato === 'estraneo' ? 'Questo account non è tra le persone di casa.' : 'Non riesco a leggere i dati della casa. Controlla la connessione.'}</p>
            <div className="dc-pila">
              <button className="btn primary dc-largo" onClick={riprova}>Riprova</button>
              <button className="btn dc-largo" onClick={() => server.auth.signOut()}>Esci</button>
            </div>
          </div>
        ) : (
          <form className="card" onSubmit={entra}>
            <label className="fld"><small>Email</small><input name="email" type="email" autoComplete="username" required /></label>
            <label className="fld"><small>Password</small><input name="password" type="password" autoComplete="current-password" required /></label>
            <p className="dc-errore" role="alert">{errore}</p>
            <button className="btn primary dc-largo" disabled={attesa}>{attesa ? 'Entro…' : 'Entra'}</button>
          </form>
        )}
      </main>
    </div>
  )
}
