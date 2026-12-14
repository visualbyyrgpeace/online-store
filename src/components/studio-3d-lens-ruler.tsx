"use client";

import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import type { Viewer } from "@/lib/studio-3d";

/**
 * Thước kéo kiểu vòng xoay tiêu cự (focal length) của ống kính.
 * Không phải zoom: khi đổi tiêu cự, camera tự lùi ra / tiến vào để vật thể giữ nguyên cỡ trong khung
 * (kiểu "dolly zoom"), nên chỉ có phối cảnh thay đổi:
 *  - kéo sang phải = góc rộng: camera áp sát, phối cảnh méo mạnh, gần to xa nhỏ;
 *  - kéo sang trái = tele: camera lùi xa, phối cảnh dẹt, vật thể như bị nén lại.
 * Con lăn chuột và phím ←/→ cũng dùng được; bấm đúp để về tiêu cự ban đầu.
 */

const F_MIN = 12; // mm, góc rất rộng
const F_MAX = 200; // mm, tele
const SENSOR_H = 24; // mm, chiều cao cảm biến full-frame (three.js dùng FOV dọc)
const LEN = 1400; // chiều dài thước (px) từ F_MIN tới F_MAX
const STEP = 7; // khoảng cách giữa hai vạch (px)

const fovToT = (fov: number) => {
  const f = SENSOR_H / 2 / Math.tan((fov * Math.PI) / 360);
  return Math.min(1, Math.max(0, Math.log(f / F_MIN) / Math.log(F_MAX / F_MIN)));
};
const tToFov = (t: number) => {
  const f = F_MIN * Math.pow(F_MAX / F_MIN, t);
  return (2 * Math.atan(SENSOR_H / 2 / f) * 180) / Math.PI;
};
const MARKS = [12, 14, 16, 18, 21, 24, 28, 35, 40, 45, 50, 60, 70, 85, 100, 120, 135, 170, 200]; // số mm ghi trên thước
const clamp01 = (n: number) => (n < 0 ? 0 : n > 1 ? 1 : n);

export function LensRuler({ getViewer }: { getViewer: () => Viewer | null }) {
  const [t, setT] = useState(() => {
    const fov = getViewer()?.camera.fov;
    return typeof fov === "number" && fov > 0 ? fovToT(fov) : fovToT(30);
  });
  const home = useRef(t);
  const [width, setWidth] = useState(320);
  const [dragging, setDragging] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; t: number } | null>(null);

  const apply = (next: number) => {
    const v = clamp01(next);
    setT(v);
    const viewer = getViewer();
    const cam = viewer?.camera;
    if (viewer && cam) {
      const newFov = tToFov(v);
      const oldFov = typeof cam.fov === "number" && cam.fov > 0 ? cam.fov : newFov;
      // giữ nguyên cỡ vật thể tại điểm nhìn: khoảng cách tỉ lệ nghịch với tan(fov/2)
      const k = Math.tan((oldFov * Math.PI) / 360) / Math.tan((newFov * Math.PI) / 360);
      const tg = viewer.controls.target;
      const p = cam.position;
      p.set(tg.x + (p.x - tg.x) * k, tg.y + (p.y - tg.y) * k, tg.z + (p.z - tg.z) * k);
      cam.fov = newFov;
      cam.updateProjectionMatrix();
      viewer.controls.update();
    }
  };

  // Theo dõi bề rộng khung chứa (màn hình hẹp thì thước tự co lại).
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(Math.max(120, Math.round(el.clientWidth))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Đồng bộ khi tiêu cự bị đổi từ nơi khác (ví dụ nút đặt lại góc nhìn).
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      if (drag.current) return;
      const fov = getViewer()?.camera.fov;
      if (typeof fov !== "number" || fov <= 0) return;
      const next = fovToT(fov);
      setT((prev) => (Math.abs(prev - next) > 1e-4 ? next : prev));
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [getViewer]);

  // Vẽ các vạch; kéo thì cả thước trượt theo ngón tay.
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const H = 34;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(width * dpr);
    cv.height = Math.round(H * dpr);
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, H);
    const offset = t * LEN;
    const first = Math.floor((offset - width / 2) / STEP) - 1;
    const last = Math.ceil((offset + width / 2) / STEP) + 1;
    ctx.lineCap = "round";
    for (let i = first; i <= last; i++) {
      const pos = i * STEP;
      if (pos < 0 || pos > LEN) continue;
      const x = width / 2 + pos - offset;
      const major = i % 10 === 0;
      const mid = i % 5 === 0;
      const h = major ? 11 : mid ? 8 : 5;
      ctx.strokeStyle = major ? "#64748b" : mid ? "#94a3b8" : "#cbd5e1";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, H - 5);
      ctx.lineTo(x, H - 5 - h);
      ctx.stroke();
    }
    // số tiêu cự: nhỏ, mờ, nằm trên vạch; chính giữa là tiêu cự đang dùng
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "500 9px ui-sans-serif, system-ui, sans-serif";
    ctx.fillStyle = "#94a3b8";
    for (const mm of MARKS) {
      const x = width / 2 + (Math.log(mm / F_MIN) / Math.log(F_MAX / F_MIN)) * LEN - offset;
      if (Math.abs(x - width / 2) > 26) ctx.fillText(String(mm), x, 10);
    }
    ctx.font = "600 10px ui-sans-serif, system-ui, sans-serif";
    ctx.fillStyle = "#ef4444";
    ctx.fillText(`${Math.round(F_MIN * Math.pow(F_MAX / F_MIN, t))} mm`, width / 2, 10);
  }, [t, width]);

  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, t };
    setDragging(true);
  };
  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    // thước đi theo ngón tay: kéo sang phải thì vạch nhỏ hơn trượt về giữa → góc rộng hơn
    apply(d.t - (e.clientX - d.x) / LEN);
  };
  const onUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    drag.current = null;
    setDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  };
  const onKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const s = e.shiftKey ? 0.05 : 0.01;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      apply(t + s);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      apply(t - s);
    }
  };

  return (
    <div ref={boxRef} className="pointer-events-none w-full max-w-[18rem]">
      <div
        role="slider"
        tabIndex={0}
        aria-label="Tiêu cự camera"
        aria-valuemin={0}
        aria-valuemax={1}
        aria-valuenow={Number(t.toFixed(3))}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onKeyDown={onKey}
        onWheel={(e) => apply(t + e.deltaY * 0.0006)}
        onDoubleClick={() => apply(home.current)}
        className={`pointer-events-auto relative h-[34px] touch-none select-none overflow-hidden rounded-xl border border-slate-200/60 bg-white/70 shadow-sm outline-none backdrop-blur focus-visible:ring-2 focus-visible:ring-slate-900/50 ${
          dragging ? "cursor-grabbing" : "cursor-grab"
        }`}
      >
        <canvas
          ref={canvasRef}
          className="absolute inset-0 h-full w-full"
          style={{ maskImage: "linear-gradient(to right, transparent, #000 22%, #000 78%, transparent)", WebkitMaskImage: "linear-gradient(to right, transparent, #000 22%, #000 78%, transparent)" }}
        />
        <span className="pointer-events-none absolute bottom-1 left-1/2 h-[15px] w-[1.5px] -translate-x-1/2 rounded-full bg-red-500" aria-hidden="true" />
      </div>
    </div>
  );
}
