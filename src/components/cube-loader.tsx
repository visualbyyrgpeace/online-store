"use client";

import { useEffect, useRef, useState } from "react";

// 4 mặt bên được đổ đầy dần từ đáy; nắp trên và đáy chỉ có viền.
const SIDES = ["", "rotateY(180deg) ", "rotateY(90deg) ", "rotateY(-90deg) "];
const CAPS = ["rotateX(90deg) ", "rotateX(-90deg) "];

/** Màn hình tải: khối lập phương xoay và đầy dần theo phần trăm, không có khung nền. */
export function CubeLoader({ progress, delayMs = 0 }: { progress: number; delayMs?: number }) {
  const [shown, setShown] = useState(0);
  const current = useRef(0);
  const [visible, setVisible] = useState(delayMs === 0);
  const latest = useRef(progress);

  useEffect(() => {
    latest.current = progress;
  }, [progress]);

  // Có delayMs (đổi mẫu): chỉ hiện nếu hết thời gian chờ mà tệp vẫn chưa tải xong. Tải nhanh thì không hiện gì,
  // tránh chớp. Đã tải xong (từ 90%) thì chỉ còn dựng mô hình, cũng không bật lên nữa.
  useEffect(() => {
    if (delayMs === 0) return;
    const t = window.setTimeout(() => {
      if (latest.current < 90) setVisible(true);
    }, delayMs);
    return () => window.clearTimeout(t);
  }, [delayMs]);

  // Con số thật tăng theo từng nấc: cho giá trị hiển thị đuổi theo từ từ để nhìn mượt.
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      let next = current.current + (progress - current.current) * (1 - Math.exp(-4 * dt));
      if (progress - next < 0.3) next = progress;
      current.current = next;
      setShown(next);
      if (next !== progress) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [progress]);

  if (!visible) return null;
  const percent = Math.round(shown);
  return (
    <div
      className="flex flex-col items-center gap-3 text-center"
      role="progressbar"
      aria-label="Đang tải mô hình 3D"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={progress}
    >
      <div className="mb-6 mt-4 [perspective:600px]" aria-hidden="true">
        <div className="cube-loader">
          {SIDES.map((turn) => (
            <i key={turn} style={{ transform: `${turn}translateZ(36px)` }}>
              <b style={{ transform: `scaleY(${shown / 100})` }} />
            </i>
          ))}
          {CAPS.map((turn) => (
            <i key={turn} style={{ transform: `${turn}translateZ(36px)` }} />
          ))}
        </div>
      </div>
      <p className="text-[22px] font-medium tabular-nums text-slate-900">{percent}%</p>
      <p className="text-sm text-slate-500">Đang tải mô hình…</p>
    </div>
  );
}
