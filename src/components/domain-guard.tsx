"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { CubeLoader } from "@/components/cube-loader";

// Chỉ chạy trên tên miền của mình. Đổi tên miền thì sửa ở đây.
const DOMAIN = "dowdee.click";
const allowed = () => {
  const h = window.location.hostname;
  return h === DOMAIN || h.endsWith(`.${DOMAIN}`) || h === "localhost" || h === "127.0.0.1";
};
const noop = () => () => {};

export function DomainGuard({ children }: { children: ReactNode }) {
  // null = chưa biết tên miền (HTML dựng sẵn, JavaScript chưa chạy): hiện màn hình đang tải thay vì câu báo sai tên miền.
  const ok = useSyncExternalStore<boolean | null>(noop, allowed, () => null);
  if (ok) return <>{children}</>;
  if (ok === null)
    return (
      <div className="grid min-h-[60vh] place-items-center">
        <CubeLoader progress={0} />
      </div>
    );
  return (
    <p className="py-20 text-center text-sm text-slate-600">
      Phần mềm này chỉ chạy tại <a className="font-semibold underline" href={`https://${DOMAIN}`}>{DOMAIN}</a>.
    </p>
  );
}
