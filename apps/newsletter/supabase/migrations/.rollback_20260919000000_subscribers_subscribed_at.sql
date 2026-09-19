-- Rollback for 20260919000000_subscribers_subscribed_at.sql (documental).
-- ATTENZIONE: togliere la colonna rimette in crash /api/cron/send-followups e
-- /api/cron/expire-pending, che la nominano nella select.
ALTER TABLE public.subscribers ALTER COLUMN subscribed_at DROP DEFAULT;
ALTER TABLE public.subscribers DROP COLUMN IF EXISTS subscribed_at;
