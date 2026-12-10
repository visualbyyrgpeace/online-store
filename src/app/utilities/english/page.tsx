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
        aria-label="Công thức và ghi nhớ"
        title="Công thức và ghi nhớ"
        className="mb-4 grid h-10 w-10 place-items-center rounded-full border border-slate-200 bg-white text-slate-700 transition hover:border-slate-900 hover:text-slate-950 active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-950"
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5z" />
          <path d="M4 21h15" />
          <path d="m9 8 4 4M13 8l-4 4" />
        </svg>
      </Link>
      <EnglishUtility />
    </ToolShell>
  );
}
