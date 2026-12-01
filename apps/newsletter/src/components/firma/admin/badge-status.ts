/**
 * B6 — guard between free-text database states and the shared StatusBadge,
 * which only knows a fixed set of states.
 */
import type { BadgeStatus } from "../StatusBadge";

export interface BadgeProps {
  status: BadgeStatus;
  label?: string;
}

const SUBSCRIBER: Record<string, BadgeProps> = {
  confirmed: { status: "confirmed" },
  pending: { status: "pending" },
  blocked: { status: "blocked" },
  expired: { status: "expired" },
  // "unblock" on the API parks the address here (see api/admin/subscribers/[id]).
  unsubscribed: { status: "archived", label: "Disiscritto" },
};

export function subscriberBadge(status: string | null | undefined): BadgeProps | null {
  if (!status) return null;
  return SUBSCRIBER[status] ?? null;
}
