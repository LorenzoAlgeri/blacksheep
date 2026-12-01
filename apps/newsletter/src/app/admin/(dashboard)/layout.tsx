import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { basePath } from "@/lib/base-path";
import { AdminNav } from "@/components/admin/AdminNav";
import { StatusIsland } from "@/components/firma/StatusIsland";
import { LogoDraw } from "@/components/firma/admin/LogoDraw";
import { TonightPill } from "@/components/firma/admin/TonightPill";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();

  if (!session) {
    redirect("/newsletter/admin/login");
  }

  // F11 reads the events API, which only exists with the list feature on.
  const listEnabled = process.env.BLACKSHEEP_LIST_ENABLED === "true";

  return (
    <div className="admin-layout flex flex-col min-h-dvh">
      <header className="relative flex items-center justify-between px-4 py-3 border-b border-bs-cream/10">
        <div className="flex items-center gap-3">
          {/* F1: the mark draws itself on the first arrival of the session. */}
          <LogoDraw onceKey="admin-dashboard" width={28} height={18} restOpacity={0.3} />
          <span className="font-[family-name:var(--font-brand)] text-sm tracking-wider text-bs-cream/50">
            ADMIN
          </span>
          {listEnabled && <TonightPill basePath={basePath} />}
        </div>
        <AdminNav />
      </header>
      <main className="flex-1 p-4">{children}</main>
      {/* F9 + F10: one island for long jobs, it also drives the live favicon. */}
      <StatusIsland basePath={basePath} />
    </div>
  );
}
