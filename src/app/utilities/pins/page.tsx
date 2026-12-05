import type { Metadata } from "next";
import { PinnedSites } from "@/components/pinned-sites";
import { ToolShell } from "@/components/utilities/tool-shell";

export const metadata: Metadata = { title: "Ghim trang web" };

export default function PinsPage() {
  return (
    <ToolShell title="Ghim trang web" width="max-w-3xl">
      <PinnedSites />
    </ToolShell>
  );
}
