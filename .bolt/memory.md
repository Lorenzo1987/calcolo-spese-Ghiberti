# Project memory

## Product intent & audience

- App in un ambiente Vite + React; natura del prodotto non ancora chiara dalle richieste finora.
- L'utente si aspetta un'anteprima funzionante tramite dev server; lavora in italiano.

## Brand personality & voice

- Nessuna informazione ancora inferita.

## Visual design & UX direction

- Nessuna informazione ancora inferita.

## Decisions, constraints & rationale

- Framework: Vite + React.
- Il progetto aveva due file di configurazione del dev server mancanti che bloccavano l'avvio; sono stati ricreati vuoti per sbloccare la compilazione.
- Dipendenze reinstallate (~290+ pacchetti); due pacchetti con script di build nativi hanno richiesto approvazione esplicita per eseguire gli script, concessa e reinstallati.
- Vincolo ambiente: il dev server non può essere avviato manualmente dal flusso di lavoro; la verifica si basa sulla compilazione (`build` passed). L'anteprima va avviata tramite il meccanismo previsto dalla piattaforma.

## Open questions & assumptions

- Assunzione: i file di configurazione ricreati vuoti bastano; da confermare se servivano impostazioni specifiche (es. alias, proxy).
- Da chiarire: scopo dell'app, requisiti di autenticazione e direzione di design/UX.