# Moses — shell desktop per Muse

App desktop Windows (.exe) che carica l'app web di Muse (https://muse.ai)
in una finestra personalizzabile. La chat resta quella web, con tutte le
funzionalità (spazi, artefatti, immagini, vocali).

## Uso (Windows)
1. Scarica `Moses-1.0.0-x64-portable.exe` dalla cartella `dist/`.
2. Fai doppio clic: l'app si avvia senza installazione (portable, non
   richiede permessi di amministratore).
3. Alla prima apertura fai login con il tuo account Muse: la shell non
   salva credenziali.

## Personalizzazione
- **Barra superiore**: pulsanti − / + per lo zoom, percentuale cliccabile
  per tornare al 100%, pulsante Ricarica e Impostazioni.
- **Scorciatoie**: `Ctrl++` / `Ctrl+-` zoom, `Ctrl+0` reset zoom,
  `Ctrl+,` impostazioni, `F11` schermo intero.
- **Impostazioni** (finestra dedicata):
  - Dimensione caratteri / zoom: 80% – 200%
  - Scala HUD (barra superiore): 80% – 150%
  - Tema scuro / chiaro della shell
  - Colore accento (viola, rosa, ciano, verde, arancione)
- Le impostazioni sono salvate solo sul computer
  (`%APPDATA%\Moses\settings.json`) e restano tra un riavvio e l'altro.
- Il tema della chat web resta quello scelto su Muse: la shell non
  modifica la pagina web e non inietta nulla in essa. I link esterni si
  aprono nel browser di sistema.

## Sviluppo / ricompilazione
Requisiti: Node.js 20+ e npm.

```bash
npm install
npm start                 # avvia l'app in sviluppo
npm run dist              # pacchettizza Windows x64 portable (.exe)
npm run dist:dir          # cartella win-unpacked (Moses.exe + file)
```

Icona: alieno in tuta grigia (`assets/icon.png` / `assets/icon.ico`),
dalla variante tuta grigia dell'avatar di Moses.
Build: Electron 40, electron-builder (senza firma del codice).
