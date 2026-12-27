# Project memory

## Product intent & audience

- App di gestione spese per condominio che replica fedelmente un programma originale disegnato su Figma; l'utente confronta l'output con il design originale.
- Dati: 8 appartamenti con quote di spese; spese raggruppate in gruppi con navigazione tra gruppi.
- Schede note: 'Spese', 'Condomini', 'Reparto'.
- L'utente lavora in italiano e si aspetta un'anteprima funzionante tramite dev server.

## Brand personality & voice

- Nessuna informazione ancora inferita.

## Visual design & UX direction

- In "Condomini": i due appartamenti di ogni piano (Int. A e Int. B) sempre affiancati in due colonne (`grid-cols-2`), desktop e mobile, senza mai sbordare dallo schermo.
- In "Reparto": tabella larga e ariosa su desktop con pulsanti 'Riepilogo per appartamento' e 'Stampa riepilogo' a destra, badge azzurri '+8 apt.', riga 'Totale €' evidenziata.
- Su mobile, Reparto usa colonne compatte ('App.', 'Ab.', prime voci di spesa, 'Totale'), icona stampante e paginazione delle voci in basso (selettore 'Voci 1-2/3') per sfogliare le spese.
- Vincolo forte dell'utente: evitare qualsiasi scorrimento orizzontale; preferire paginazione delle colonne su mobile rispetto allo scroll laterale.
- Righe della tabella sempre tutte visibili (nessuna paginazione delle righe); navigazione per gruppi di spese solo se i gruppi sono molti.

## Decisions, constraints & rationale

- Framework: Vite + React.
- La scheda 'Spese' è off-limits: logica di calcolo, formule, dati e finestre modali non vanno mai toccati; le modifiche grafiche sono ammesse solo nelle altre schede.
- Dev server non avviabile manualmente nel flusso di lavoro; la verifica si basa sulla compilazione (`build` passed); anteprima tramite meccanismo di piattaforma.
- Config dev server ricreati vuoti per sbloccare la compilazione; dipendenze reinstallate con approvazione esplicita per script di build nativi.
- Rimosso il sistema di paginazione righe nel Reparto: nascondeva quote su schermi bassi, in contrasto con il design Figma. Calcoli delle quote invariati.

## Open questions & assumptions

- Assunzione: i file di configurazione ricreati vuoti bastano; da confermare se servivano impostazioni specifiche (es. alias, proxy).
- Da chiarire: requisiti di autenticazione e direzione di design complessiva oltre alle schede Reparto e Condomini.
- Direzione scelta per il mobile del Reparto: paginazione delle colonne in basso (lo scroll orizzontale è stato escluso dall'utente).