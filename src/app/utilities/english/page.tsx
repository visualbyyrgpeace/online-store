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
        className="mb-5 flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm shadow-sm transition hover:border-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-950"
      >
        <span>
          <span className="font-semibold text-slate-950">Công thức & ghi nhớ</span>
          <span className="ml-2 text-slate-500">Ngữ pháp A1 → C2, bảng từ cần thuộc</span>
        </span>
        <span aria-hidden>→</span>
      </Link>
      <EnglishUtility />
    </ToolShell>
  );
}
