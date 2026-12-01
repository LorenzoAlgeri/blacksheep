/**
 * B6 — one status badge with icon for subscribers, events and campaigns.
 * References: pixlpin.com/d/animated-status-badge-micro-interactions,
 * pixlpin.com/d/workflow-status-tag-badges-dark-mode.
 */
import { FirmaIcon, type FirmaIconName } from "./icons";

export type BadgeStatus =
  | "confirmed"
  | "pending"
  | "blocked"
  | "expired"
  | "draft"
  | "published"
  | "archived"
  | "scheduled"
  | "sent";

const META: Record<BadgeStatus, { label: string; icon: FirmaIconName }> = {
  confirmed: { label: "Confermato", icon: "check" },
  pending: { label: "In attesa", icon: "clock" },
  blocked: { label: "Bloccato", icon: "ban" },
  expired: { label: "Scaduto", icon: "cross" },
  draft: { label: "Bozza", icon: "draft" },
  published: { label: "Pubblicato", icon: "check" },
  archived: { label: "Archiviato", icon: "archive" },
  scheduled: { label: "Programmata", icon: "calendar" },
  sent: { label: "Inviata", icon: "send" },
};

interface StatusBadgeProps {
  status: BadgeStatus;
  label?: string;
  className?: string;
}

export function StatusBadge({ status, label, className = "" }: StatusBadgeProps) {
  const meta = META[status];
  return (
    <span className={`firma-badge ${className}`} data-status={status}>
      <FirmaIcon name={meta.icon} size={12} />
      <span>{label ?? meta.label}</span>
    </span>
  );
}
