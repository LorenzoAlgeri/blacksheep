# Link per la porta: scansione dei pass senza credenziali admin

Data: 2026-12-29. Richiesta e scelte di Lorenzo: link per serata (opzione A), scadenza 12 ore dopo la
fine della serata. Le altre scelte sono segnate come proposte.

## Perche'

Lo scanner sta dentro `/admin`. Chi sta alla porta oggi avrebbe bisogno della password admin, che apre
anche iscritti, newsletter e impostazioni.

## Come funziona

1. L'admin apre "Iscritti" della serata. Nel riquadro "Chi sta alla porta" sceglie l'ora di fine serata
   (proposta: 05:00) e crea il link. Lo copia o lo condivide, per esempio su WhatsApp.
2. Chi sta alla porta apre il link e vede solo lo scanner di quella serata.
3. Il link smette di funzionare 12 ore dopo la fine scelta. Con fine alle 05:00, alle 17:00.

L'ora di fine non esiste nel database: la sceglie l'admin e viaggia dentro il link. Cosi' non serve
nessuna migrazione.

## Regole

- Il link contiene serata e scadenza, firmate con HMAC-SHA256 completo e `QR_SIGNING_SECRET`. Un
  prefisso diverso separa lo scopo dai pass: un pass non apre la porta e un link non vale come pass.
- La firma e la scadenza si controllano sul server a ogni richiesta, non solo all'apertura.
- Chi ha il link vede nomi e ingressi della serata. Mai email, genere, storico o altre pagine.
- Il codice sta dopo il `#` dell'indirizzo (`/newsletter/porta#DP1...`), la parte che il browser non manda
  a nessun server: non finisce nei log, nelle anteprime di WhatsApp o ai servizi esterni caricati dalla
  pagina (Cookiebot). Le API lo ricevono in un'intestazione.
- Il link usa il dominio `newsletter.`: su `www` la fotocamera e' vietata dalle intestazioni del sito.
- Gli ingressi segnati dal link portano `marked_by = porta`.
- Pagina non indicizzata, nessuna cache.

## Limiti dichiarati

- Un link non si annulla da solo prima della scadenza. Freno d'emergenza: archiviare la serata, che
  blocca subito ogni link di quella serata. Per questo la serata si archivia quando la porta ha finito.
- Cambiare `QR_SIGNING_SECRET` spegne tutti i link, ma anche tutti i pass gia' mandati.
- Chi riceve il link puo' girarlo ad altri. Vale per una sola serata.
- La lista contiene i codici dei pass, che servono a riconoscere i QR senza rete. Un codice apre solo il pass
  (nome e serata), mai email o altri dati.
- Senza rete lo scanner continua con la lista salvata; gli ingressi partono quando torna il segnale.
- Con due telefoni, ognuno vede gli ingressi dell'altro solo dopo "Aggiorna la lista" (come oggi).

## Correzioni collegate

- Se il server rifiuta gli ingressi, oggi lo scanner tace. Ora lo dice e riprova da solo.
- A link scaduto i nomi salvati sul telefono si cancellano, ma solo quando la pagina parla con il server:
  un telefono che non riapre piu' la pagina li conserva. Gli ingressi non ancora inviati restano.

## Alternative scartate

- Ruolo "porta" con password: password da gestire e modifica al login.
- PIN: si indovina, e il limitatore di tentativi e' in memoria.
- Link registrati nel database: annullabili uno a uno, ma serve una migrazione.

## Skill usate

`superpowers:test-driven-development` (test visti fallire prima del codice) e `pixlpin-firma`: la firma visiva
resta quella del `FIRMA.md` nella PR #19, qui si riusano i componenti esistenti. Di
`auth-implementation-patterns`, `api-design-principles` e `accessibility-compliance` sono stati letti solo i
punti principali.

## Prova del 2026-12-29

App compilata, database finto, Chromium con una fotocamera finta che mostra un QR: 27 controlli su 27.
Tra questi: link valido, scaduto, con scadenza o serata cambiate a mano, firmato con altra chiave, pass usato
come link, serata archiviata, server giu' e poi di nuovo su. Manca la prova con un telefono vero.
