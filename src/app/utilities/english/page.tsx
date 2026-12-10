import type { Metadata } from "next";
import Link from "next/link";
import { EnglishUtility } from "@/components/english-utility";
import { ToolShell } from "@/components/utilities/tool-shell";

export const metadata: Metadata = { title: "Học tiếng Anh" };

export default function EnglishPage() {
  return (
    <ToolShell title="Học tiếng Anh" width="max-w-3xl">
      <Link
        href="/utilities/english/grammar/"
        className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 transition hover:border-slate-900 hover:text-slate-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-950"
      >
        Công thức & ghi nhớ <span aria-hidden>→</span>
      </Link>
      <EnglishUtility />
    </ToolShell>
  );
}
