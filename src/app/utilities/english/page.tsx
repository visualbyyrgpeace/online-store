import type { Metadata } from "next";
import { EnglishUtility } from "@/components/english-utility";
import { ToolShell } from "@/components/utilities/tool-shell";

export const metadata: Metadata = { title: "Học tiếng Anh" };

export default function EnglishPage() {
  return (
    <ToolShell title="Học tiếng Anh" width="max-w-3xl">
      <EnglishUtility />
    </ToolShell>
  );
}
