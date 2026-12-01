import { notFound } from "next/navigation";
import { FirmaShowcaseClient } from "./FirmaShowcaseClient";

/**
 * Dev-only showcase of the product signature (docs/design/2026-11-30-firma).
 * Renders every firma component with fake data, so they can be reviewed and
 * screenshotted without a database or an admin session. Hidden in production.
 */
export default function FirmaShowcasePage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <FirmaShowcaseClient />;
}
