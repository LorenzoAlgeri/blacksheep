-- ============================================================
-- BLACK SHEEP - la produzione ha tutto quello che il codice si aspetta?
--
-- Generato il 2026-09-19 leggendo TUTTE le migration del repo:
-- 11 tabelle, 89 colonne, piu' il vincolo 'expired' su subscribers.status.
--
-- Perche' esiste: subscribed_at mancava in produzione da cinque mesi senza
-- che nessuno se ne accorgesse, e il cron dei follow-up falliva in silenzio.
-- Meglio controllare tutto adesso che scoprirne un'altra la sera dell'evento.
--
-- Come si usa: incolla TUTTO nel SQL editor di Supabase PRODUZIONE, premi Run.
--
--   RISULTATO ATTESO: nessuna riga ("Success. No rows returned").
--   Ogni riga che esce e' qualcosa che il codice cerchera' e che non c'e'.
-- ============================================================

with attesa(tabella, colonna) as (values
    ('contact_help_requests', 'created_at'),
    ('contact_help_requests', 'email'),
    ('contact_help_requests', 'id'),
    ('contact_help_requests', 'ip'),
    ('contact_help_requests', 'message'),
    ('contact_help_requests', 'name'),
    ('contact_help_requests', 'phone'),
    ('contact_help_requests', 'resolved_at'),
    ('contact_help_requests', 'resolved_by'),
    ('contact_help_requests', 'user_agent'),
    ('event_attendance', 'attended_at'),
    ('event_attendance', 'event_id'),
    ('event_attendance', 'marked_by'),
    ('event_attendance', 'subscriber_id'),
    ('list_event_registrations', 'consent_version'),
    ('list_event_registrations', 'event_id'),
    ('list_event_registrations', 'id'),
    ('list_event_registrations', 'ip'),
    ('list_event_registrations', 'registered_at'),
    ('list_event_registrations', 'source'),
    ('list_event_registrations', 'subscriber_id'),
    ('list_event_registrations', 'user_agent'),
    ('list_events', 'capacity'),
    ('list_events', 'created_at'),
    ('list_events', 'created_by'),
    ('list_events', 'description'),
    ('list_events', 'event_date'),
    ('list_events', 'id'),
    ('list_events', 'published_at'),
    ('list_events', 'registration_deadline'),
    ('list_events', 'slug'),
    ('list_events', 'status'),
    ('list_events', 'title'),
    ('list_events', 'updated_at'),
    ('list_events', 'venue'),
    ('newsletter_campaign_recipients', 'attempts'),
    ('newsletter_campaign_recipients', 'campaign_id'),
    ('newsletter_campaign_recipients', 'created_at'),
    ('newsletter_campaign_recipients', 'failed_at'),
    ('newsletter_campaign_recipients', 'last_error'),
    ('newsletter_campaign_recipients', 'opened_at'),
    ('newsletter_campaign_recipients', 'sent_at'),
    ('newsletter_campaign_recipients', 'subscriber_token'),
    ('newsletter_campaigns', 'created_at'),
    ('newsletter_campaigns', 'html'),
    ('newsletter_campaigns', 'id'),
    ('newsletter_campaigns', 'opened_unique_count'),
    ('newsletter_campaigns', 'recipient_count'),
    ('newsletter_campaigns', 'sent_at'),
    ('newsletter_campaigns', 'sent_count'),
    ('newsletter_campaigns', 'source'),
    ('newsletter_campaigns', 'subject'),
    ('pending_event_intents', 'created_at'),
    ('pending_event_intents', 'event_id'),
    ('pending_event_intents', 'id'),
    ('pending_event_intents', 'subscriber_id'),
    ('push_subscriptions', 'auth'),
    ('push_subscriptions', 'created_at'),
    ('push_subscriptions', 'endpoint'),
    ('push_subscriptions', 'id'),
    ('push_subscriptions', 'last_used_at'),
    ('push_subscriptions', 'subscriber_id'),
    ('scheduled_newsletters', 'created_at'),
    ('scheduled_newsletters', 'html'),
    ('scheduled_newsletters', 'id'),
    ('scheduled_newsletters', 'scheduled_at'),
    ('scheduled_newsletters', 'sent'),
    ('scheduled_newsletters', 'subject'),
    ('site_config', 'id'),
    ('site_config', 'tagline'),
    ('site_config', 'updated_at'),
    ('site_config', 'venue'),
    ('subscribers', 'confirmed_at'),
    ('subscribers', 'consent_version'),
    ('subscribers', 'created_at'),
    ('subscribers', 'email'),
    ('subscribers', 'follow_up_count'),
    ('subscribers', 'follow_up_last_sent_at'),
    ('subscribers', 'gender'),
    ('subscribers', 'id'),
    ('subscribers', 'instagram_handle'),
    ('subscribers', 'name'),
    ('subscribers', 'phone'),
    ('subscribers', 'status'),
    ('subscribers', 'subscribed_at'),
    ('subscribers', 'subscribed_ip'),
    ('subscribers', 'subscribed_user_agent'),
    ('subscribers', 'token'),
    ('subscribers', 'updated_at')
),
presenti as (
  select table_name::text as tabella, column_name::text as colonna
    from information_schema.columns
   where table_schema = 'public'
),
tabelle_presenti as (
  select table_name::text as tabella
    from information_schema.tables
   where table_schema = 'public'
),
colonne_mancanti as (
  select a.tabella,
         a.colonna,
         (case when t.tabella is null then 'TABELLA MANCANTE'
                                      else 'COLONNA MANCANTE' end)::text as problema
    from attesa a
    left join presenti p on p.tabella = a.tabella and p.colonna = a.colonna
    left join tabelle_presenti t on t.tabella = a.tabella
   where p.colonna is null
),
-- La migration del sunset non aggiunge una colonna ma allarga un CHECK: senza
-- questo controllo passerebbe inosservata, e il cron /api/cron/expire-pending
-- fallirebbe a ogni scrittura con "violates check constraint".
vincolo_expired as (
  select 'subscribers'::text as tabella,
         'status'::text as colonna,
         'IL CHECK NON ACCETTA IL VALORE expired'::text as problema
   where not exists (
     select 1
       from pg_constraint
      where conrelid = to_regclass('public.subscribers')
        and contype = 'c'
        and pg_get_constraintdef(oid) ilike '%expired%'
   )
)
select * from colonne_mancanti
union all
select * from vincolo_expired
 order by 3, 1, 2;
