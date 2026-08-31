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
