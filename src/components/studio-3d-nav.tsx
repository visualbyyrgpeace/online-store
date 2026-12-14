"use client";

import { useRef, type PointerEvent as ReactPointerEvent } from "react";
import type { Viewer } from "@/lib/studio-3d";

/** 3 công cụ điều hướng kiểu Blender (ứng với chuột trái / phải / lăn): giữ vào nút rồi kéo. */
type Tool = "orbit" | "pan" | "zoom";
type XYZ = { x: number; y: number; z: number };

const TOOLS: { id: Tool; label: string; path: string }[] = [
  { id: "orbit", label: "Xoay (chuột trái)", path: "M16.47 7.5C15.64 4.24 13.95 2 12 2 9.24 2 7 6.48 7 12s2.24 10 5 10c.34 0 .68-.07 1-.2M15.19 13.71l3.82 1.86-1.86 3.81M19 15.57c-1.8.89-4.27 1.43-7 1.43-5.52 0-10-2.24-10-5s4.48-5 10-5c4.84 0 8.87 1.72 9.8 4" },
  { id: "pan", label: "Di chuyển (chuột phải)", path: "M18 11V6a2 2 0 0 0-4 0M14 10V4a2 2 0 0 0-4 0v2M10 10.5V6a2 2 0 0 0-4 0v8M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15" },
  { id: "zoom", label: "Thu phóng (lăn chuột)", path: "M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0zM21 21l-4.35-4.35M11 8v6M8 11h6" },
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
    <div className="flex flex-col gap-1">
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
          className="grid h-9 w-9 cursor-grab touch-none place-items-center rounded-lg text-slate-600 transition hover:text-slate-950 active:scale-90 active:cursor-grabbing active:text-black focus-visible:outline focus-visible:outline-1 focus-visible:outline-slate-900/60"
        >
          <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={t.path} />
          </svg>
        </button>
      ))}
    </div>
  );
}
