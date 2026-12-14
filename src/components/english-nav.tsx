"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SlidingTrack, tabCls } from "@/components/english-tabs";
import { BookIcon, FormulaIcon } from "@/components/utilities/tool-icons";

const ITEMS = [
  { href: "/utilities/english/", label: "Thẻ từ vựng", Icon: BookIcon },
  { href: "/utilities/english/grammar/", label: "Công thức & ghi nhớ", Icon: FormulaIcon },
] as const;

/** Thanh chuyển giữa hai phần của mục Học tiếng Anh (nằm trong layout nên giữ nguyên khi đổi trang). */
export function EnglishNav() {
  const pathname = usePathname() ?? "";
  const index = pathname.startsWith("/utilities/english/grammar") ? 1 : 0;
  return (
    <nav aria-label="Học tiếng Anh" className="mx-auto mb-6 w-full max-w-md">
      <SlidingTrack count={ITEMS.length} index={index}>
        {ITEMS.map(({ href, label, Icon }, i) => (
          <Link key={href} href={href} aria-current={i === index ? "page" : undefined} className={tabCls(i === index)}>
            <Icon className="h-4 w-4" />
            {label}
          </Link>
        ))}
      </SlidingTrack>
    </nav>
  );
}
