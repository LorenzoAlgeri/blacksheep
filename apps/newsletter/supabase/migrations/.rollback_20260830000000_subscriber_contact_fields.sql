-- Rollback for 20260830000000_subscriber_contact_fields.sql (documental, not auto-applied).
-- WARNING: dropping the columns destroys every phone/instagram collected since the migration.
DROP INDEX IF EXISTS public.idx_subscribers_instagram_handle;
DROP INDEX IF EXISTS public.idx_subscribers_phone;
ALTER TABLE public.subscribers DROP CONSTRAINT IF EXISTS subscribers_instagram_format_check;
ALTER TABLE public.subscribers DROP CONSTRAINT IF EXISTS subscribers_phone_format_check;
ALTER TABLE public.subscribers DROP COLUMN IF EXISTS instagram_handle;
ALTER TABLE public.subscribers DROP COLUMN IF EXISTS phone;
