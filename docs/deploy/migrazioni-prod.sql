-- ============================================================
-- BLACK SHEEP — migrazioni da eseguire in produzione
-- Aggiornato il 2026-09-19.
--
-- COME USARLO: incolla TUTTO questo file nel SQL editor di Supabase
-- (progetto di PRODUZIONE) e premi Run. Tutto e' idempotente: se una parte
-- e' gia' stata applicata, rieseguirla non fa danni.
--
-- In fondo ci sono le verifiche: devono restituire quello che dicono i
-- commenti. Se una verifica fallisce, fermati e mandami l'errore.
-- ============================================================

BEGIN;

-- ---------- 1/3: subscribed_at, la colonna mancante in produzione ----------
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

-- ---------- 2/3: telefono e Instagram sugli iscritti ----------
-- ============================================================
-- Fase 0 — contact fields on subscribers: phone + instagram_handle
-- ============================================================
--
-- Why: email alone cannot reach this audience (WhatsApp reads at a far higher
-- rate than email in Italian nightlife) and cannot be joined to an identity
-- across channels. Both columns are NULLABLE: ~2.5k legacy rows predate them,
-- and the newsletter form keeps them optional by product decision (D1 in
-- docs/ROADMAP.md). The event-registration flow requires phone at the app
-- layer, not here — a DB-level NOT NULL would break every legacy row.
--
-- Storage format is enforced by CHECK so that a value written by any route is
-- directly usable by the WhatsApp Business API later:
--   phone            -> E.164, e.g. +393331234567
--   instagram_handle -> bare lowercase handle, e.g. blacksheep.community_
-- Normalization happens in src/lib/contact-fields.ts.
--
-- Idempotent: safe to re-run.
-- Rollback: .rollback_20260830000000_subscriber_contact_fields.sql

ALTER TABLE public.subscribers
  ADD COLUMN IF NOT EXISTS phone text,
  ADD COLUMN IF NOT EXISTS instagram_handle text;

ALTER TABLE public.subscribers DROP CONSTRAINT IF EXISTS subscribers_phone_format_check;
ALTER TABLE public.subscribers ADD CONSTRAINT subscribers_phone_format_check
  CHECK (phone IS NULL OR phone ~ '^\+[1-9][0-9]{6,14}$');

ALTER TABLE public.subscribers DROP CONSTRAINT IF EXISTS subscribers_instagram_format_check;
ALTER TABLE public.subscribers ADD CONSTRAINT subscribers_instagram_format_check
  CHECK (instagram_handle IS NULL OR instagram_handle ~ '^[a-z0-9._]{1,30}$');

COMMENT ON COLUMN public.subscribers.phone IS
  'E.164 phone (+393331234567). NULL for legacy rows and newsletter-only signups; required at app level when registering for an event.';
COMMENT ON COLUMN public.subscribers.instagram_handle IS
  'Bare lowercase Instagram handle, never verified against Instagram. Enrichment/identity-matching data only.';

-- Deliberately NOT unique: a shared household number must not block a signup.
-- Partial indexes keep them small while the columns are mostly NULL.
CREATE INDEX IF NOT EXISTS idx_subscribers_phone
  ON public.subscribers (phone) WHERE phone IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_subscribers_instagram_handle
  ON public.subscribers (instagram_handle) WHERE instagram_handle IS NOT NULL;

-- ---------- 3/3: stato 'expired' per la sunset policy ----------
-- ============================================================
-- Fase 0 — sunset policy: new subscriber status 'expired'
-- ============================================================
--
-- An address that never confirms is dead weight: it inflates the list and, under
-- the Google/Yahoo bulk sender rules, a list full of never-confirmed addresses
-- is a deliverability risk. After 14 days the daily cron
-- /api/cron/expire-pending marks it 'expired'.
--
-- Marked, never deleted: the GDPR consent trail (ip, user agent, consent
-- version, timestamps) must survive, and the person can subscribe again — the
-- subscribe route treats a non-pending row as re-subscribable.
--
-- Senders are unaffected by construction: the newsletter only targets
-- 'confirmed', the follow-up cron only targets 'pending'.
--
-- Idempotent. Rollback: .rollback_20260831000000_subscriber_sunset_status.sql

ALTER TABLE public.subscribers DROP CONSTRAINT IF EXISTS subscribers_status_check;
ALTER TABLE public.subscribers ADD CONSTRAINT subscribers_status_check
  CHECK (status IN ('pending', 'confirmed', 'unsubscribed', 'blocked', 'expired'));

-- The sweep scans pending rows oldest-first; this keeps it cheap as the list grows.
CREATE INDEX IF NOT EXISTS idx_subscribers_pending_created
  ON public.subscribers (created_at)
  WHERE status = 'pending';

COMMENT ON COLUMN public.subscribers.status IS
  'pending → confirmed (double opt-in) → unsubscribed. blocked = hard bounce/complaint or admin block. expired = never confirmed within 14 days (sunset policy).';

COMMIT;

-- ============================================================
-- VERIFICHE (esegui dopo il COMMIT)
-- ============================================================

-- A) Devono comparire 3 righe: instagram_handle, phone, subscribed_at.
select column_name, is_nullable from information_schema.columns
 where table_name = 'subscribers'
   and column_name in ('phone','instagram_handle','subscribed_at')
 order by column_name;

-- B) Il vincolo sullo stato deve includere 'expired':
select pg_get_constraintdef(oid) from pg_constraint
 where conname = 'subscribers_status_check';

-- C) Quadro della lista: quanti iscritti per stato.
select status, count(*) from subscribers group by status order by 2 desc;

-- D) Quanti verranno marcati 'expired' alla prima esecuzione del cron:
select count(*) as pending_da_oltre_14_giorni from subscribers
 where status = 'pending'
   and coalesce(subscribed_at, created_at) < now() - interval '14 days';

-- E) Elenco completo delle colonne, per confrontarlo con quello che il
--    codice si aspetta (mandamelo se qualcosa non torna):
select column_name, data_type, is_nullable from information_schema.columns
 where table_name = 'subscribers' order by ordinal_position;
