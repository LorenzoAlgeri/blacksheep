/**
 * F5 — the seal at the door. On ENTRA a seal with a scalloped, stamp-like
 * edge and a check lands in 200 ms; GIÀ ENTRATO gets a lighter double check,
 * NON È IN LISTA / CODICE NON VALIDO a struck mark. Pure CSS animation keyed
 * on each scan: it never delays the next read.
 * References (look only): pixlpin.com/d/holographic-3d-glass-verified-badge-animation,
 * pixlpin.com/d/stamp-style-cards. The "stamp landing" motion has no public
 * Pixlpin reference without an account.
 */
import { FirmaIcon } from "../icons";
import type { DoorOutcome } from "./door-feedback";

/** Scalloped edge: 16 bumps around a 40px radius circle. */
function scallopPath(cx = 50, cy = 50, r = 40, bumps = 16, depth = 4): string {
  const points: string[] = [];
  const steps = bumps * 2;
  for (let i = 0; i <= steps; i++) {
    const angle = (i / steps) * Math.PI * 2 - Math.PI / 2;
    const radius = i % 2 === 0 ? r + depth : r - depth * 0.2;
    points.push(
      `${(cx + radius * Math.cos(angle)).toFixed(2)} ${(cy + radius * Math.sin(angle)).toFixed(2)}`,
    );
  }
  return `M${points.join(" L")}Z`;
}

const EDGE = scallopPath();

export function DoorSeal({ status, scanKey }: { status: DoorOutcome | null; scanKey: number }) {
  if (!status) return null;

  if (status === "ok") {
    return (
      <span key={scanKey} className="firma-seal" data-seal="ok" aria-hidden="true">
        <svg viewBox="0 0 100 100" width="100%" height="100%">
          <path data-seal-edge d={EDGE} className="firma-seal__edge" />
          <circle cx="50" cy="50" r="31" className="firma-seal__ring" />
          <path d="M35 51l10 10 21-22" className="firma-seal__check" />
        </svg>
      </span>
    );
  }

  return (
    <span
      key={scanKey}
      className="firma-seal firma-seal--mark"
      data-seal={status}
      aria-hidden="true"
    >
      <FirmaIcon
        name={status === "already" ? "check-double" : status === "unknown" ? "ban" : "alert"}
        size={44}
      />
    </span>
  );
}
