# Moses — shell desktop per Muse

App desktop Windows (.exe) che carica l'app web di Muse (https://muse.ai)
in una finestra personalizzabile. La chat resta quella web, con tutte le
funzionalità (spazi, artefatti, immagini, vocali).

## Novità della 1.1.0
- **Finestra custom**: niente cornice di Windows. Barra del titolo fatta
  da noi (trascinabile, con pulsanti riduci / ingrandisci / chiudi) e
  angoli arrotondati (Windows 11).
- **HUD moderna in vetro**: barra superiore con trasparenza e sfocatura,
  bottoni tondi, pulsante per lo schermo intero.
- **Moses animato**: l'alieno in alto a destra si muove (saltello,
  inclinazione), ogni tanto mostra una nuvoletta con una frase a caso.
  La sua dimensione si regola in Personalizzazione (40–120 px).
- **Menu laterale a sezioni**: Impostazioni, Personalizzazione,
  Aggiornamenti, Scorciatoie, Info. Niente più finestra impostazioni
  separata: tutto sta nel pannello.
- **Installer + aggiornamenti automatici**: l'app ora si installa con
  un setup (non più portable) e controlla le nuove versioni su GitHub,
  scaricandole e installandole al riavvio.

## Uso (Windows)
1. Scarica `Moses-1.1.0-x64-setup.exe` dalla sezione Release di GitHub.
2. Esegui l'installer (non richiede permessi di amministratore).
3. Alla prima apertura fai login con il tuo account Muse: la shell non
   salva credenziali.

## Personalizzazione
- **Barra superiore**: menu ☰, pulsanti − / + per lo zoom, percentuale
  cliccabile per tornare al 100%, Ricarica, schermo intero ⛶,
  Impostazioni ⚙, controlli finestra.
- **Pannello laterale** (dal menu ☰):
  - *Impostazioni*: avatar animato, frasi casuali, aggiornamenti automatici.
  - *Personalizzazione*: zoom caratteri 80% – 200%, scala HUD 80% – 150%,
    dimensione avatar animato 40 – 120 px, tema scuro / chiaro, colore
    accento (viola, rosa, ciano, verde, arancione).
  - *Aggiornamenti*: versione corrente, controllo manuale, installazione.
  - *Scorciatoie*: elenco dei tasti rapidi.
  - *Info*: versione e link al repository.
- **Scorciatoie**: `Ctrl++` / `Ctrl+-` zoom, `Ctrl+0` reset zoom,
  `Ctrl+,` impostazioni, `F11` schermo intero, `Ctrl+R` ricarica.
  Doppio clic sulla barra: ingrandisci / ripristina la finestra.
- Le impostazioni sono salvate solo sul computer
  (`%APPDATA%\Moses\settings.json`) e restano tra un riavvio e l'altro.
- Il tema della chat web resta quello scelto su Muse: la shell non
  modifica la pagina web e non inietta nulla in essa. I link esterni si
  aprono nel browser di sistema.

## Aggiornamenti automatici
L'app installata controlla le Release di GitHub (Karma99x/Moses-desktop)
all'avvio e dal pannello Aggiornamenti. Quando trova una nuova versione
la scarica e la installa al riavvio.

Per pubblicare una nuova versione:
```bash
git tag v1.2.0
git push origin v1.2.0
```
Il workflow GitHub Actions compila l'installer Windows e crea la
Release in automatico. Serve solo il tag: la versione in `package.json`
deve corrispondere.

## Sviluppo / ricompilazione
Requisiti: Node.js 20+ e npm.

```bash
npm install
npm start                 # avvia l'app in sviluppo
npm run dist              # pacchettizza installer Windows x64 (.exe)
npm run dist:dir          # cartella win-unpacked (Moses.exe + file)
```

Icona: alieno in tuta grigia (`assets/icon.png` / `assets/icon.ico`),
dalla variante tuta grigia dell'avatar di Moses.
Build: Electron 40, electron-builder (senza firma del codice).
