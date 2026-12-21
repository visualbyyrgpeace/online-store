"use client";

import type { HTMLAttributes, ReactNode } from "react";

/** Thanh chọn có nền đen trượt mượt sang mục đang chọn. Các nút con dùng `tabCls(on)`. */
export function SlidingTrack({
  count,
  index,
  children,
  className = "",
  ...rest
}: {
  count: number;
  index: number;
  children: ReactNode;
} & HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      {...rest}
      className={`relative grid rounded-full border border-slate-200 bg-white p-1 ${className}`}
      style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-1 left-1 top-1 rounded-full bg-slate-950 transition-transform duration-300 ease-[cubic-bezier(.4,0,.2,1)]"
        style={{
          width: `calc((100% - 0.5rem) / ${count})`,
          transform: `translateX(${Math.max(0, index) * 100}%)`,
        }}
      />
      {children}
    </div>
  );
}

export const tabCls = (on: boolean) =>
  `relative z-10 flex items-center justify-center gap-2 rounded-full px-3 py-2 text-sm font-semibold max-sm:px-2 max-sm:text-[13px] max-sm:leading-tight transition-colors duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-950 ${
    on ? "text-white" : "text-slate-600 hover:text-slate-950"
  }`;
