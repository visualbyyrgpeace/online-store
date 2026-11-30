"use client";

import { useEffect, useRef } from "react";
import type { Viewer } from "@/lib/studio-3d";

/**
 * Gizmo trục XYZ kiểu Blender: Z xanh dương hướng lên, X đỏ, Y xanh lá. Xoay theo camera.
 * (three.js dùng trục Y hướng lên nên đổi sang kiểu Blender: X = X, Y = -Z, Z = Y.)
 * Bấm vào một trục để chuyển camera nhìn theo trục đó.
 */
export type AxisDir = [number, number, number];

const AXES: { id: string; label: string; color: string; dir: AxisDir }[] = [
  { id: "x", label: "X", color: "#ff3653", dir: [1, 0, 0] },
  { id: "y", label: "Y", color: "#8bdc00", dir: [0, 0, -1] },
  { id: "z", label: "Z", color: "#2c8fff", dir: [0, 1, 0] },
];

type Node = { key: string; label: string; color: string; dir: AxisDir; positive: boolean; sx: number; sy: number; depth: number; r: number };

export function AxisGizmo({ getViewer, onPick, size = 96 }: { getViewer: () => Viewer | null; onPick: (dir: AxisDir) => void; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const nodes = useRef<Node[]>([]);
  const hover = useRef<string | null>(null);
  const inside = useRef(false);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = size * dpr;
    c.height = size * dpr;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);
      const v = getViewer();
      if (!v) return;
      const el = v.camera.matrixWorld.elements;
      const e = (i: number) => el[i] ?? 0;
      const R = size * 0.3;
      const cx = size / 2;
      const cy = size / 2;
      const list: Node[] = [];
      for (const a of AXES) {
        for (const sign of [1, -1]) {
          const d: AxisDir = [a.dir[0] * sign, a.dir[1] * sign, a.dir[2] * sign];
          const sx = d[0] * e(0) + d[1] * e(1) + d[2] * e(2);
          const sy = d[0] * e(4) + d[1] * e(5) + d[2] * e(6);
          const depth = d[0] * e(8) + d[1] * e(9) + d[2] * e(10);
          list.push({ key: a.id + (sign > 0 ? "+" : "-"), label: a.label, color: a.color, dir: d, positive: sign > 0, sx: cx + sx * R, sy: cy - sy * R, depth, r: sign > 0 ? 9 : 6 });
        }
      }
      list.sort((p, q) => p.depth - q.depth);
      nodes.current = list;

      ctx.beginPath();
      ctx.arc(cx, cy, size / 2 - 2, 0, Math.PI * 2);
      ctx.fillStyle = inside.current ? "rgba(255,255,255,0.65)" : "rgba(255,255,255,0.35)";
      ctx.fill();

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "700 11px system-ui, sans-serif";
      for (const n of list) {
        ctx.globalAlpha = 0.55 + 0.45 * ((n.depth + 1) / 2);
        if (n.positive) {
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(n.sx, n.sy);
          ctx.strokeStyle = n.color;
          ctx.lineWidth = 2.5;
          ctx.lineCap = "round";
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(n.sx, n.sy, n.r, 0, Math.PI * 2);
        if (n.positive) {
          ctx.fillStyle = n.color;
          ctx.fill();
        } else {
          ctx.fillStyle = n.color + "66";
          ctx.fill();
          ctx.strokeStyle = n.color;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
        if (hover.current === n.key) {
          ctx.beginPath();
          ctx.arc(n.sx, n.sy, n.r + 2, 0, Math.PI * 2);
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        if (n.positive) {
          ctx.fillStyle = "rgba(15,23,42,0.85)";
          ctx.fillText(n.label, n.sx, n.sy + 0.5);
        }
        ctx.globalAlpha = 1;
      }
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [getViewer, size]);

  const hit = (ev: { clientX: number; clientY: number }): Node | null => {
    const b = ref.current?.getBoundingClientRect();
    if (!b) return null;
    const px = ev.clientX - b.left;
    const py = ev.clientY - b.top;
    const list = nodes.current;
    for (let i = list.length - 1; i >= 0; i--) {
      const n = list[i];
      if (n && Math.hypot(px - n.sx, py - n.sy) <= n.r + 3) return n;
    }
    return null;
  };

  return (
    <canvas
      ref={ref}
      aria-label="Trục XYZ"
      style={{ width: size, height: size }}
      className="touch-none select-none"
      onPointerMove={(e) => {
        inside.current = true;
        const n = hit(e);
        hover.current = n?.key ?? null;
        e.currentTarget.style.cursor = n ? "pointer" : "";
      }}
      onPointerLeave={() => {
        inside.current = false;
        hover.current = null;
      }}
      onClick={(e) => {
        const n = hit(e);
        if (n) onPick(n.dir);
      }}
    />
  );
}
