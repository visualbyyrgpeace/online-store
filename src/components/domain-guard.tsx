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
  const ok = useSyncExternalStore(noop, allowed, () => false);
  if (ok) return <>{children}</>;
  return (
    <p className="py-20 text-center text-sm text-slate-600">
      Phần mềm này chỉ chạy tại <a className="font-semibold underline" href={`https://${DOMAIN}`}>{DOMAIN}</a>.
    </p>
  );
}
