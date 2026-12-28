-- Perche' chi ha scritto all'assistenza non ha ricevuto l'email.
-- SOLA LETTURA: due SELECT, non modificano nulla. Da incollare nel SQL editor
-- di Supabase PRODUZIONE, una query alla volta (l'editor mostra solo l'ultima).
-- L'evento e' quello pubblicato con la data piu' vicina ad adesso.

-- 1) Da dove arriva la lista. `email_link` = bottone della newsletter: fino al
--    deploy di questa correzione, a queste persone non e' partita nessuna email.
WITH evento AS (
  SELECT id, title, event_date
  FROM public.list_events
  WHERE status = 'published'
  ORDER BY abs(extract(epoch FROM event_date - now()))
  LIMIT 1
)
SELECT e.title, r.source, count(*) AS iscritti,
       round(100.0 * count(*) / sum(count(*)) OVER (), 1) AS percentuale
FROM evento e
JOIN public.list_event_registrations r ON r.event_id = e.id
GROUP BY e.title, r.source
ORDER BY iscritti DESC;

-- 2) Una riga per ogni persona che ha scritto negli ultimi 7 giorni, con la causa.
WITH evento AS (
  SELECT id
  FROM public.list_events
  WHERE status = 'published'
  ORDER BY abs(extract(epoch FROM event_date - now()))
  LIMIT 1
),
richieste AS (
  SELECT DISTINCT ON (lower(trim(email)))
         lower(trim(email)) AS email, name, message, created_at
  FROM public.contact_help_requests
  WHERE created_at > now() - interval '7 days'
  ORDER BY lower(trim(email)), created_at DESC
)
SELECT
  q.created_at AS richiesta_il,
  q.name,
  q.email,
  q.message,
  s.status AS stato_iscritto,
  r.source AS origine,
  r.registered_at AS in_lista_dal,
  CASE
    WHEN s.id IS NULL THEN 'Indirizzo mai iscritto: probabile errore di battitura'
    WHEN s.status = 'blocked' THEN 'Bloccato (rimbalzo o spam): non riceve nulla e il sito non glielo dice'
    WHEN s.status = 'pending' THEN 'Email di conferma mai cliccata: non e'' ancora in lista. Cercarla in Resend'
    WHEN s.status <> 'confirmed' THEN 'Disiscritto o scaduto: deve iscriversi di nuovo'
    WHEN r.id IS NULL THEN 'Iscritto alla newsletter ma non alla lista di questa serata'
    WHEN r.source = 'email_link' THEN 'Entrato dal bottone della newsletter: email mai inviata dal codice'
    ELSE 'Email tentata dal modulo: cercare l''indirizzo in Resend'
  END AS causa
FROM richieste q
LEFT JOIN public.subscribers s ON lower(s.email) = q.email
LEFT JOIN public.list_event_registrations r
       ON r.subscriber_id = s.id AND r.event_id = (SELECT id FROM evento)
ORDER BY causa, q.created_at DESC;
