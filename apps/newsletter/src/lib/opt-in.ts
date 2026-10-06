/**
 * Columns that restart the opt-in cycle of a subscriber.
 *
 * Every upsert that puts someone back to 'pending' and sends a fresh
 * confirmation email is a new opt-in. Without these fields the old
 * subscribed_at / follow_up_* values survive the upsert: the sunset cron
 * (14 days from subscribed_at) would expire a person who just re-subscribed
 * before they can confirm, and the follow-up cron would count reminders that
 * belong to the previous cycle.
 */
export function optInRestartFields(now: Date = new Date()) {
  return {
    subscribed_at: now.toISOString(),
    follow_up_count: 0,
    follow_up_last_sent_at: null,
  };
}
