-- ============================================================
-- BLACK SHEEP — migrazioni da eseguire in produzione
-- Generato il 2026-09-18 per il deploy di Fase 0 + Fase 1.
--
-- COME USARLO: incolla TUTTO questo file nel SQL editor di Supabase
-- (progetto di PRODUZIONE) e premi Run una volta sola.
-- Tutto e' idempotente: rieseguirlo non fa danni.
-- In fondo ci sono le query di verifica: devono restituire le righe
-- descritte nei commenti.
-- ============================================================

BEGIN;

-- ---------- 1/2: telefono e Instagram sugli iscritti ----------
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

-- ---------- 2/2: stato 'expired' per la sunset policy ----------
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
-- VERIFICHE (esegui dopo il COMMIT, una alla volta)
-- ============================================================

-- A) Devono comparire 2 righe, entrambe con is_nullable = YES:
select column_name, is_nullable from information_schema.columns
 where table_name = 'subscribers' and column_name in ('phone','instagram_handle');

-- B) Il vincolo sullo stato deve includere 'expired':
select pg_get_constraintdef(oid) from pg_constraint
 where conname = 'subscribers_status_check';

-- C) Controllo di realta' (quanti iscritti, quanti in attesa da oltre 14 giorni:
--    sono quelli che il cron marchera' 'expired' alla prima esecuzione):
select status, count(*) from subscribers group by status order by 2 desc;
select count(*) as pending_da_oltre_14_giorni from subscribers
 where status = 'pending' and coalesce(subscribed_at, created_at) < now() - interval '14 days';
