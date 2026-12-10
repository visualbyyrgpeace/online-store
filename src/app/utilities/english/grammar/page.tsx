import type { Metadata } from "next";
import { EnglishGrammar } from "@/components/english-grammar";
import { ToolShell } from "@/components/utilities/tool-shell";

export const metadata: Metadata = { title: "Công thức tiếng Anh" };

export default function EnglishGrammarPage() {
  return (
    <ToolShell title="Công thức & ghi nhớ" width="max-w-3xl">
      <EnglishGrammar />
    </ToolShell>
  );
}
