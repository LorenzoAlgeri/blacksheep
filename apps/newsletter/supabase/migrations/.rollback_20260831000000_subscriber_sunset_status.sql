-- Rollback for 20260831000000_subscriber_sunset_status.sql (documental).
-- Any row already marked 'expired' must be moved back before the CHECK is narrowed,
-- otherwise the constraint cannot be recreated.
UPDATE public.subscribers SET status = 'pending' WHERE status = 'expired';
DROP INDEX IF EXISTS public.idx_subscribers_pending_created;
ALTER TABLE public.subscribers DROP CONSTRAINT IF EXISTS subscribers_status_check;
ALTER TABLE public.subscribers ADD CONSTRAINT subscribers_status_check
  CHECK (status IN ('pending', 'confirmed', 'unsubscribed', 'blocked'));
