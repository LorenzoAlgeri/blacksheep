/**
 * B14 — status banner with one action, instead of coloured text.
 * Reference: pixlpin.com/d/branch-and-chat-status-notification-banners.
 */
import { FirmaIcon, type FirmaIconName } from "./icons";

type Tone = "info" | "warning" | "error" | "success";

const ICON: Record<Tone, FirmaIconName> = {
  info: "info",
  warning: "alert",
  error: "alert",
  success: "check",
};

interface BannerProps {
  tone?: Tone;
  children: React.ReactNode;
  action?: { label: string; onClick: () => void };
  icon?: FirmaIconName;
  className?: string;
}

export function Banner({ tone = "info", children, action, icon, className = "" }: BannerProps) {
  return (
    <div
      className={`firma-banner ${className}`}
      data-tone={tone}
      role={tone === "error" ? "alert" : "status"}
    >
      <FirmaIcon name={icon ?? ICON[tone]} size={18} />
      <div className="firma-banner__text">{children}</div>
      {action && (
        <button type="button" className="firma-banner__action" onClick={action.onClick}>
          {action.label}
        </button>
      )}
    </div>
  );
}

/** B7 — blurred skeleton rows while a list loads. */
export function SkeletonRows({
  rows = 5,
  label = "Caricamento",
}: {
  rows?: number;
  label?: string;
}) {
  return (
    <div className="firma-skeleton" role="status" aria-label={label}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="firma-skeleton__row" style={{ opacity: 1 - i * 0.12 }} />
      ))}
    </div>
  );
}
