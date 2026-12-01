import type { Metadata } from "next";
import { Suspense } from "react";
import { SubscriberTable } from "@/components/admin/SubscriberTable";
import { Banner, SkeletonRows } from "@/components/firma/Banner";

export const metadata: Metadata = {
  title: "Iscritti — BLACK SHEEP Admin",
  robots: { index: false, follow: false },
};

export default async function AdminDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  const params = await searchParams;
  const showFeatureDisabledNotice = params.notice === "feature_disabled";

  return (
    <div className="mx-auto max-w-2xl py-8">
      {showFeatureDisabledNotice && (
        <Banner tone="info" className="mb-6">
          Feature non abilitata.
        </Banner>
      )}
      <h1 className="font-[family-name:var(--font-brand)] text-xl tracking-wider text-bs-cream mb-4">
        ISCRITTI
      </h1>
      <Suspense fallback={<SkeletonRows rows={6} label="Caricamento iscritti" />}>
        <SubscriberTable />
      </Suspense>
    </div>
  );
}
