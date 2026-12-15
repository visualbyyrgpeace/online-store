"use client";

import { useSyncExternalStore, type ReactNode } from "react";

// Chỉ chạy trên tên miền của mình. Đổi tên miền thì sửa ở đây.
const DOMAIN = "dowdee.click";
const allowed = () => {
  const h = window.location.hostname;
  return h === DOMAIN || h.endsWith(`.${DOMAIN}`) || h === "localhost" || h === "127.0.0.1";
};
const noop = () => () => {};

export function DomainGuard({ children }: { children: ReactNode }) {
  // null = chưa biết tên miền (HTML dựng sẵn, JavaScript chưa chạy): hiện thẻ đang tải thay vì câu báo sai tên miền.
  const ok = useSyncExternalStore<boolean | null>(noop, allowed, () => null);
  if (ok) return <>{children}</>;
  if (ok === null)
    return (
      <div className="grid min-h-[60vh] place-items-center" role="status">
        <div className="w-full max-w-xs rounded-2xl bg-white p-5 text-center shadow-sm">
          <p className="text-2xl font-semibold tabular-nums text-slate-900">0%</p>
          <div className="mt-3 h-1.5 w-full rounded-full bg-slate-200" />
          <p className="mt-3 text-sm text-slate-600">Đang tải mô hình 3D…</p>
        </div>
      </div>
    );
  return (
    <p className="py-20 text-center text-sm text-slate-600">
      Phần mềm này chỉ chạy tại <a className="font-semibold underline" href={`https://${DOMAIN}`}>{DOMAIN}</a>.
    </p>
  );
}
