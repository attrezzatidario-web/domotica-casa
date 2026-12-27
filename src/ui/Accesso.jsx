import { useState } from 'react'
import { server } from '../lib/server.js'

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
    <div className="accesso">
      <main>
        <img src={logo} alt="" width="72" height="72" />
        <h1>Casa</h1>
        {stato === 'attesa' ? <div className="vuoto" role="status">Apro la casa…</div> : chiuso ? (
          <div className="pila">
            <p>{stato === 'estraneo' ? 'Questo account non è tra le persone di casa.' : 'Non riesco a leggere i dati della casa. Controlla la connessione.'}</p>
            <div className="pila">
              <button className="btn pieno" onClick={riprova}>Riprova</button>
              <button className="btn" onClick={() => server.auth.signOut({ scope: 'local' })}>Esci</button>
            </div>
          </div>
        ) : (
          <form className="pila" onSubmit={entra}>
            <label className="campo"><small>Email</small><input name="email" type="email" autoComplete="username" required /></label>
            <label className="campo"><small>Password</small><input name="password" type="password" autoComplete="current-password" required /></label>
            <p className="errore" role="alert">{errore}</p>
            <button className="btn pieno" disabled={attesa}>{attesa ? 'Entro…' : 'Entra'}</button>
          </form>
        )}
      </main>
    </div>
  )
}
