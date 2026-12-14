"use client";

import { useRef, type PointerEvent as ReactPointerEvent } from "react";
import type { Viewer } from "@/lib/studio-3d";

/** 3 công cụ điều hướng kiểu Blender (ứng với chuột trái / phải / lăn): giữ vào nút rồi kéo. */
type Tool = "orbit" | "pan" | "zoom";
type XYZ = { x: number; y: number; z: number };

const TOOLS: { id: Tool; label: string; path: string }[] = [
  { id: "orbit", label: "Xoay (chuột trái)", path: "M20 12a8 8 0 1 1-2.6-5.9M18 3v4h-4" },
  { id: "pan", label: "Di chuyển (chuột phải)", path: "M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3" },
  { id: "zoom", label: "Thu phóng (lăn chuột)", path: "M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0zM15.5 15.5 21 21M8 10.5h5M10.5 8v5" },
];

function move(v: Viewer, tool: Tool, dx: number, dy: number) {
  const pos = v.camera.position as unknown as XYZ;
  const target = v.controls.target as unknown as XYZ;
  const limits = v.controls as unknown as { minDistance?: number; maxDistance?: number };
  const h = Math.max(1, v.renderer.domElement.clientHeight);
  let x = pos.x - target.x;
  let y = pos.y - target.y;
  let z = pos.z - target.z;
  let r = Math.hypot(x, y, z) || 1;

  if (tool === "pan") {
    // trục phải / lên của camera trong không gian thế giới
    const e = (v.camera.matrixWorld as unknown as { elements: number[] }).elements;
    const k = (2 * r * Math.tan((((v.camera.fov ?? 30) / 2) * Math.PI) / 180)) / h;
    for (const [i, axis] of (["x", "y", "z"] as const).entries()) {
      const d = (-(e[i] ?? 0) * dx + (e[4 + i] ?? 0) * dy) * k;
      pos[axis] += d;
      target[axis] += d;
    }
  } else {
    if (tool === "zoom") {
      const next = Math.min(limits.maxDistance ?? Infinity, Math.max(limits.minDistance ?? 0.01, r * Math.exp(dy * 0.008)));
      x *= next / r;
      y *= next / r;
      z *= next / r;
    } else {
      const theta = Math.atan2(x, z) - (dx / h) * Math.PI * 2;
      const phi = Math.min(Math.PI - 0.01, Math.max(0.01, Math.acos(y / r) - (dy / h) * Math.PI * 2));
      r = Math.max(r, 0.01);
      x = r * Math.sin(phi) * Math.sin(theta);
      y = r * Math.cos(phi);
      z = r * Math.sin(phi) * Math.cos(theta);
    }
    pos.x = target.x + x;
    pos.y = target.y + y;
    pos.z = target.z + z;
  }
  v.controls.update();
}

export function NavTools({ getViewer }: { getViewer: () => Viewer | null }) {
  const last = useRef<{ x: number; y: number } | null>(null);
  const stop = () => {
    last.current = null;
  };
  return (
    <div className="flex flex-col gap-1.5">
      {TOOLS.map((t) => (
        <button
          key={t.id}
          type="button"
          title={t.label}
          aria-label={t.label}
          onPointerDown={(e: ReactPointerEvent<HTMLButtonElement>) => {
            if (e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            last.current = { x: e.clientX, y: e.clientY };
          }}
          onPointerMove={(e) => {
            const p = last.current;
            const v = getViewer();
            if (!p || !v) return;
            last.current = { x: e.clientX, y: e.clientY };
            move(v, t.id, e.clientX - p.x, e.clientY - p.y);
          }}
          onPointerUp={stop}
          onPointerCancel={stop}
          onLostPointerCapture={stop}
          className="grid h-9 w-9 cursor-grab touch-none place-items-center rounded-full border border-slate-200/80 bg-white/90 text-slate-700 backdrop-blur transition hover:bg-slate-100 active:cursor-grabbing active:bg-slate-900 active:text-white"
        >
          <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={t.path} />
          </svg>
        </button>
      ))}
    </div>
  );
}
