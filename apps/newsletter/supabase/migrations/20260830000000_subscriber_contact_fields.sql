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
