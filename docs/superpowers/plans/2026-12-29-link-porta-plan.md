# Piano: link per la porta

Progetto: `docs/superpowers/specs/2026-12-29-link-porta-design.md`. Ogni passo parte da un test che fallisce.

- [x] `src/lib/door-token.ts`: firma e verifica (serata, scadenza, scopo separato dai pass).
- [x] `src/lib/door-time.ts`: fine serata nel fuso di Roma e scadenza a +12 ore.
- [x] `src/lib/door-access.ts`, `src/lib/guest-list.ts` e `src/lib/record-scans.ts`: logica condivisa, estratta dalle API admin.
- [x] `POST /api/admin/events/[id]/door-link`: crea il link, solo admin.
- [x] `GET /api/door/guestlist` e `POST /api/door/checkin`: solo con codice valido.
- [x] `DoorScanner`: funziona anche con il codice, avvisa se gli ingressi vengono rifiutati e riprova.
- [x] Pagina `/porta` (codice dopo il `#`): scanner, oppure messaggio per link scaduto o non valido.
- [x] Bottone "Link per la porta" nella pagina iscritti della serata.
- [x] Prova in locale con link valido, scaduto, manomesso, di un'altra serata e con serata archiviata.
- [x] Trovato per strada: disiscrizione, 404 ed errore si vedevano nere. Corrette, con test sui pixel.
- [x] Pubblicazione il 2026-12-29 (`bf96cb8`).
- [ ] Prova con un telefono vero.
