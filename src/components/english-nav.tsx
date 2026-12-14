import Link from "next/link";
import { BookIcon, FormulaIcon } from "@/components/utilities/tool-icons";

const ITEMS = [
  { id: "cards", href: "/utilities/english/", label: "Thẻ từ vựng", Icon: BookIcon },
  { id: "grammar", href: "/utilities/english/grammar/", label: "Công thức & ghi nhớ", Icon: FormulaIcon },
] as const;

/** Thanh chuyển giữa hai phần của mục Học tiếng Anh. */
export function EnglishNav({ current }: { current: "cards" | "grammar" }) {
  return (
    <nav
      aria-label="Học tiếng Anh"
      className="mb-6 grid w-full max-w-md grid-cols-2 gap-1 rounded-full border border-slate-200 bg-white p-1"
    >
      {ITEMS.map(({ id, href, label, Icon }) => {
        const on = id === current;
        return (
          <Link
            key={id}
            href={href}
            aria-current={on ? "page" : undefined}
            className={`flex items-center justify-center gap-2 rounded-full px-3 py-2 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-950 ${
              on ? "bg-slate-950 text-white" : "text-slate-600 hover:bg-slate-100 hover:text-slate-950"
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
