import type { Metadata } from "next";
import { EnglishGrammar } from "@/components/english-grammar";
import { EnglishNav } from "@/components/english-nav";
import { ToolShell } from "@/components/utilities/tool-shell";

export const metadata: Metadata = { title: "Công thức tiếng Anh" };

export default function EnglishGrammarPage() {
  return (
    <ToolShell title="Học tiếng Anh" width="max-w-3xl">
      <EnglishNav current="grammar" />
      <EnglishGrammar />
    </ToolShell>
  );
}
