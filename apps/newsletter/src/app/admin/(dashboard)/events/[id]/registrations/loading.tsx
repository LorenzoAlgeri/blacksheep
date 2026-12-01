import { SkeletonRows } from "@/components/firma/Banner";

/** B7: the registrations page is server-rendered; this is its loading state. */
export default function RegistrationsLoading() {
  return (
    <div className="mx-auto max-w-3xl py-8">
      <SkeletonRows rows={8} label="Caricamento registrazioni" />
    </div>
  );
}
