# Project memory

## Product intent & audience

- App di gestione spese per condominio (sezione "Reparto spese") che replica il comportamento di un programma originale disegnato su Figma: l'utente confronta l'output con il design originale.
- Struttura dati: 8 appartamenti con quote di spese; spese raggruppate in gruppi con navigazione tra gruppi.
- L'utente lavora in italiano e si aspetta un'anteprima funzionante tramite dev server.

## Brand personality & voice

- Nessuna informazione ancora inferita.

## Visual design & UX direction

- Le tabelle dati devono rispecchiare fedelmente il layout di Figma: tutte le righe (appartamenti) devono essere sempre visibili, con scorrimento verticale su schermi bassi; niente paginazione delle righe.
- Su mobile la tabella è compatta in larghezza: le colonne delle spese sono paginate con un seolutore "Voci" in basso (paginazione colonne accettata finora; alternativa proposta: scroll orizzontale, in attesa di feedback).
- La navigazione per gruppi di spese resta solo quando i gruppi sono molti.

## Decisions, constraints & rationale

- Framework: Vite + React.
- Due file di configurazione del dev server erano mancanti e bloccavano l'avvio; ricreati vuoti per sbloccare la compilazione.
- Dipendenze reinstallate (~290+ pacchetti); due pacchetti con script di build nativi hanno richiesto approvazione esplicita, concessa.
- Vincolo ambiente: il dev server non può essere avviato manualmente dal flusso di lavoro; la verifica si basa sulla compilazione (`build` passed). L'anteprima va avviata tramite il meccanismo previsto dalla piattaforma.
- Rimosso il sistema di paginazione righe nella tabella del Reparto: nascondeva le quote su schermi bassi e su mobile, in contrasto con il programma originale su Figma. I calcoli delle quote non sono stati modificati.

## Open questions & assumptions

- Assunzione: i file di configurazione ricreati vuoti bastano; da confermare se servivano impostazioni specifiche (es. alias, proxy).
- Da chiarire con l'utente: su mobile preferisce paginazione delle colonne o scroll orizzontale nella tabella.
- Da chiarire: requisiti di autenticazione e direzione di design complessiva oltre alla sezione Reparto.