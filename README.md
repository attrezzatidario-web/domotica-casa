# Domotica casa

App web installabile per comandare luci, prese, tapparelle e clima da un solo posto.

**Stato attuale:** prima versione con dispositivi simulati. I comandi non arrivano ancora ai dispositivi veri.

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
- `src/lib/ponte.js`: collegamento con la casa, oggi simulato; qui entrerà Home Assistant
- `src/lib/esempio.js`: casa di esempio
- `src/ui`: componenti dell'interfaccia
- `src/kit`: kit grafico (stile, movimento, font); le aggiunte per la domotica sono in `src/casa.css`

## Prossimi passi

1. Appartamento in 3D
2. Collegamento a Home Assistant
3. Dispositivi veri, una marca alla volta

Le chiavi di accesso non vanno mai salvate in questo repository.
