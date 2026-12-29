# Domande da fare ai ragazzi di BLACK SHEEP

> **Per Claude:** quando Lorenzo dice che sta per parlare / sta parlando con i soci, con "i ragazzi",
> con il team o con il locale, apri questo file e presentagli le domande ancora aperte, in italiano
> semplice, senza gergo tecnico. Raggruppale per argomento e mettile in ordine di quanto bloccano lo
> sviluppo. Quando arriva una risposta, scrivila qui sotto la domanda, marca la domanda come RISPOSTA
> e riporta la decisione dove serve (docs/ROADMAP.md o il codice).
>
> Ogni volta che una scelta di prodotto dipende da loro e non da noi, aggiungi la domanda qui
> NELLO STESSO COMMIT in cui scrivi il codice che la solleva.

Aggiornato: 2026-08-31.

---

## 1. Cosa ottiene chi è in lista (blocca il testo della landing)

Serve per scrivere sul sito perché conviene iscriversi. Oggi non c'è scritto niente, e abbiamo appena
aggiunto due campi in più nel form: senza un motivo visibile, si iscrive meno gente.

- [ ] Chi è in lista cosa ottiene davvero alla porta? Ingresso gratis, ridotto, salto fila, niente?
- [ ] Cambia qualcosa tra donne e uomini? (l'app già distingue, va solo detto)
- [ ] Entro che ora vale la lista? (es. "in lista entro l'1:00")
- [ ] C'è un numero massimo di persone in lista per serata, o è aperta?

## 2. Ingresso con il QR code (blocca lo sviluppo in corso)

Stiamo costruendo il codice da mostrare all'ingresso. Sono decisioni pratiche sulla serata, non
tecniche.

- [ ] Chi controlla le persone all'ingresso: uno di voi, il personale del locale, i PR?
- [ ] Con che telefono? Ne serve uno con la fotocamera libera per tutta la sera.
- [ ] Il telefono e' vostro o e' quello personale di chi sta alla porta? Se e' personale, li' sopra
      resta per la serata la lista degli ospiti: vi va bene che si vedano solo i nomi, senza email?
      (dal 2026-12-29 il link per la porta e' fatto cosi': solo nomi. A link scaduto si cancellano la prima volta
      che il telefono riapre la pagina con la rete)
- [ ] Quante persone controllano nello stesso momento, e quante entrate ci sono?
- [ ] Chi manda l'accesso a chi sta alla porta, e quando: sempre la stessa persona ogni lunedi'?
      (e' un link che si crea nel pannello e si manda su WhatsApp, uno per serata)
- [ ] A che ora finisce di solito la serata? Il link si spegne 12 ore dopo: abbiamo messo 05:00.
- [x] ~~Android o iPhone?~~ Vanno bene tutti e due: dal 2026-09-18 il QR si legge nel browser anche su
      iPhone. Resta da provare con i telefoni veri.
- [ ] Chi arriva senza il codice (batteria scarica, non l'ha ricevuto) va comunque fatto entrare
      cercandolo per nome? (noi lo prevediamo, ma decidete voi la regola)
- [ ] Una persona in lista può portare accompagnatori? Se sì, quanti, e devono essere in lista anche
      loro?
- [ ] Volete contare anche chi entra senza lista, per sapere quante persone sono passate in totale?
- [ ] Il conto delle presenze lo vedete solo voi o serve mostrarlo al locale?

## 3. Telefono e WhatsApp

Da adesso il numero di telefono si può raccogliere. Prima di usarlo bisogna decidere come.

- [ ] Volete mandare messaggi WhatsApp alla lista, o il telefono serve solo per emergenze della sera?
- [ ] Se sì: chi li scrive e chi risponde a chi replica? (i messaggi promozionali su WhatsApp si
      pagano a conversazione e vanno approvati prima, quindi va deciso il volume)
- [ ] Va bene chiedere anche il profilo Instagram a chi si iscrive?

## 4. Foto della serata

Serve per l'idea della galleria riservata a chi era presente.

- [ ] Chi scatta le foto e chi le seleziona dopo la serata?
- [ ] Entro quanto tempo sono pronte? (l'idea è mandarle entro il giorno dopo)
- [ ] Chi appare in foto deve poter chiedere di toglierle: chi se ne occupa?

## 5. Anticipo alla lista (serve solo se volete davvero fidelizzare)

Il motivo per cui uno resta iscritto invece di seguirvi solo su Instagram.

- [ ] Siete disposti a dare qualcosa alla lista PRIMA che esca su Instagram? (le date, i tavoli, un
      numero limitato di posti)
- [ ] Quanto prima: un giorno, due?
- [ ] Ci sono i tavoli? Chi li gestisce oggi e come si prenotano?

## 6. Chi usa il pannello

- [ ] Quante persone devono poter entrare nel pannello di gestione? Oggi c'è un solo accesso
      condiviso: se lo usate in più di uno, conviene dare un accesso a testa.
- [ ] Chi deve poter mandare la newsletter e chi no?

## 7. Per il progetto piu' grande (SaaS ad altri organizzatori)

Non urgente, ma sono loro la porta d'ingresso piu' veloce.

- [ ] Conoscete altri organizzatori di serate o locali che gestiscono liste a mano? Ce li
      presentereste per fargli due domande? (servono ~10 conversazioni prima di costruire il
      prodotto per altri)

---

## Risposte ricevute

_(vuoto: nessuna risposta ancora)_
