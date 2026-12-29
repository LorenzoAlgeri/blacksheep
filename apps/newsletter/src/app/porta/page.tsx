import type { Metadata } from "next";
import { DoorGate } from "@/components/door/DoorGate";

export const metadata: Metadata = {
  title: "Porta — BLACK SHEEP",
  robots: { index: false, follow: false },
};

/** Where a door link lands: the scanner for one night, with no login. */
export default function DoorPage() {
  return (
    // admin-layout: plain black instead of the site wallpaper, like the admin
    // scanner. It is read at arm's length in the dark.
    <main className="admin-layout mx-auto w-full max-w-md px-4 py-6">
      <DoorGate />
    </main>
  );
}
