import type { ReactNode } from "react";
import { EnglishNav } from "@/components/english-nav";
import { ToolShell } from "@/components/utilities/tool-shell";

export default function EnglishLayout({ children }: { children: ReactNode }) {
  return (
    <ToolShell title="Học tiếng Anh" width="max-w-3xl">
      <EnglishNav />
      {children}
    </ToolShell>
  );
}
