# Domotica casa

App web installabile per comandare luci, prese, tapparelle e clima da un solo posto.

Si entra con email e password. Stanze, dispositivi e pianta in 3D stanno in Supabase, visibili solo alle persone di casa: qui c'è solo il codice.

## Avvio

```
npm install
npm run dev
```

`npm run build` costruisce l'app nella cartella `docs`, che GitHub Pages mette online dal ramo `main`. `npm test` controlla le regole di scenari e stati.

## Installazione sul telefono

Apri il sito pubblicato. Su iPhone: Safari, Condividi, Aggiungi alla schermata Home. Su Android e PC: Chrome, Installa app.

## Struttura

- `src/lib/casa.js`: regole di dispositivi e scenari
- `src/lib/ponte.js`: manda i comandi ai dispositivi collegati
- `src/tre`: appartamento in 3D (la pianta arriva dal database)
- `supabase/functions/tuya` e `supabase/functions/ewelink`: ponti verso SmartLife e Sonoff; le chiavi stanno nei segreti di Supabase
- `src/ui`: componenti dell'interfaccia
- `src/kit`: kit grafico (stile, movimento, font); le aggiunte per la domotica sono in `src/casa.css`

## Prossimi passi

1. Sonoff tramite eWeLink
2. Home Assistant per le altre marche

Le chiavi di accesso non vanno mai salvate in questo repository.
