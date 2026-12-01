-- ============================================================
-- subscribers.subscribed_at — la colonna che il codice usa da aprile
-- ma che in produzione non e' mai stata creata
-- ============================================================
--
-- Scoperta il 2026-09-19 eseguendo le verifiche del deploy: la produzione
-- risponde "column subscribed_at does not exist". Il commento in
-- 00000000_initial_schema.sql lo diceva ("prod has no subscribed_at") e la
-- migration GDPR di aprile aveva la ALTER lasciata commentata.
--
-- Conseguenza vera: /api/cron/send-followups nomina la colonna nella select e
-- non ha fallback, quindi ogni esecuzione fallisce con 42703. I follow-up di
-- conferma non sono mai partiti in produzione. Il pannello admin sopravvive
-- solo perche' ha un fallback a `select *`.
--
-- Qui la colonna viene creata e riempita con created_at: per gli iscritti
-- esistenti il momento dell'iscrizione e' quello, non c'e' un dato migliore.
--
-- Idempotente: rieseguirla non cambia nulla.
-- Rollback: .rollback_20260919000000_subscribers_subscribed_at.sql

ALTER TABLE public.subscribers
  ADD COLUMN IF NOT EXISTS subscribed_at timestamptz;

-- Le righe gia' presenti prendono la data di creazione. Solo quelle NULL, cosi'
-- una seconda esecuzione non sovrascrive nulla.
UPDATE public.subscribers
   SET subscribed_at = created_at
 WHERE subscribed_at IS NULL
   AND created_at IS NOT NULL;

-- Da qui in avanti le nuove iscrizioni la valorizzano da sole, anche se il
-- codice applicativo non la scrive esplicitamente.
ALTER TABLE public.subscribers
  ALTER COLUMN subscribed_at SET DEFAULT now();

COMMENT ON COLUMN public.subscribers.subscribed_at IS
  'Momento dell''iscrizione. Riempita da created_at per le righe precedenti al 2026-09-19. Usata da follow-up e sunset policy per decidere da quanto tempo un contatto e'' in attesa.';
