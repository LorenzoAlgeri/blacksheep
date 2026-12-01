import { SkeletonRows } from "@/components/firma/Banner";

/** B7: blurred rows instead of the "Caricamento..." text. */
export default function AdminLoading() {
  return (
    <div className="mx-auto max-w-2xl py-8">
      <SkeletonRows rows={6} label="Caricamento" />
    </div>
  );
}
