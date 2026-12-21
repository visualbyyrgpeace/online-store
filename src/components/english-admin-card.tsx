"use client";

import Link from "next/link";
import { ArrowRightIcon, BookIcon } from "@/components/utilities/tool-icons";
import { useAuth } from "@/hooks/use-auth";
import { useQuery } from "@/hooks/use-query";
import { isCalendarAdmin } from "@/services/calendar-service";

/** Thẻ "Học tiếng Anh" ở trang Tiện ích: chỉ admin mới thấy. */
export function EnglishAdminCard() {
  const { user } = useAuth();
  const admin = useQuery<boolean>(`english-admin:${user?.id ?? "anon"}`, () => (user ? isCalendarAdmin() : Promise.resolve(false)));
  if (admin.status !== "success" || !admin.data) return null;
  return (
    <Link
      href="/utilities/english/"
      className="tool-card group flex flex-col rounded-3xl border border-slate-200 bg-white p-6 shadow-sm transition duration-200 hover:-translate-y-1 hover:border-slate-900 hover:shadow-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
    >
      <span className="mb-6 grid h-12 w-12 place-items-center rounded-2xl bg-slate-950 text-white transition group-hover:scale-105">
        <BookIcon className="h-6 w-6" />
      </span>
      <h2 className="text-lg font-semibold text-slate-950">Học tiếng Anh</h2>
      <p className="mt-1.5 text-sm leading-6 text-slate-500">Học từng từ bằng thẻ, tự điền nghĩa, đánh dấu từ đã thuộc.</p>
      <ul className="mt-4 flex flex-wrap gap-1.5">
        <li className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">Chỉ admin</li>
      </ul>
      <span className="mt-auto inline-flex items-center gap-2 pt-6 text-sm font-semibold text-slate-900">
        Mở tiện ích
        <ArrowRightIcon className="h-4 w-4 transition group-hover:translate-x-1" />
      </span>
    </Link>
  );
}
