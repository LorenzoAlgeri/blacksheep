/**
 * B8 — empty state with one action, same structure as the public
 * "00 / prossima uscita". Illustration from G3/G4.
 * Reference: pixlpin.com/d/saas-empty-state-card-transitions.
 */
import Link from "next/link";
import { Illustration, type IllustrationName } from "./Illustration";

interface EmptyStateProps {
  title: string;
  index?: string;
  description?: string;
  illustration?: IllustrationName;
  action?: { label: string; onClick?: () => void; href?: string };
  className?: string;
}

export function EmptyState({
  title,
  index,
  description,
  illustration,
  action,
  className = "",
}: EmptyStateProps) {
  return (
    <div className={`firma-empty firma-reveal ${className}`}>
      {illustration && <Illustration name={illustration} size={150} />}
      {index && <span className="firma-empty__index">{index}</span>}
      <h3 className="firma-empty__title">{title}</h3>
      {description && <p className="firma-empty__text">{description}</p>}
      {action &&
        (action.href ? (
          <Link href={action.href} className="firma-empty__action">
            {action.label}
          </Link>
        ) : (
          <button type="button" className="firma-empty__action" onClick={action.onClick}>
            {action.label}
          </button>
        ))}
    </div>
  );
}
