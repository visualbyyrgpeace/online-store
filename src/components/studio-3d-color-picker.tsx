"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { createPortal } from "react-dom";

/**
 * Bộ chỉnh màu kiểu Blender cho 3D Studio:
 *  - bánh xe màu (Hue = góc, Saturation = bán kính) + thanh Value dọc bên phải
 *  - Linear / Perceptual: chọn không gian màu dùng để hiển thị và chỉnh số
 *  - RGB / HSV: chọn kiểu 3 ô số
 *  - Hue/Saturation/Value (hoặc Red/Green/Blue) + Alpha: kéo ngang để đổi, bấm một cái để gõ số
 *  - Hex: gõ trực tiếp mã #rrggbb
 * Giá trị đưa ra/vào luôn là mã hex sRGB (#rrggbb), giống ô <input type="color"> cũ.
 */

type Space = "perceptual" | "linear";
type Model = "rgb" | "hsv";
type Vec3 = [number, number, number];

const clamp01 = (n: number) => (n < 0 ? 0 : n > 1 ? 1 : n);
const srgbToLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const linearToSrgb = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);

function hexToRgb(hex: string): Vec3 | null {
  let h = hex.trim().replace(/^#/, "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
  return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255];
}

function rgbToHex(rgb: Vec3): string {
  return "#" + rgb.map((v) => Math.round(clamp01(v) * 255).toString(16).padStart(2, "0")).join("");
}

function hsvToRgb(h: number, s: number, v: number): Vec3 {
  const hh = (((h % 1) + 1) % 1) * 6;
  const i = Math.floor(hh);
  const f = hh - i;
  const p = v * (1 - s);
  const q = v * (1 - f * s);
  const t = v * (1 - (1 - f) * s);
  switch (i % 6) {
    case 0: return [v, t, p];
    case 1: return [q, v, p];
    case 2: return [p, v, t];
    case 3: return [p, q, v];
    case 4: return [t, p, v];
    default: return [v, p, q];
  }
}

/** RGB → HSV; khi màu xám hoặc đen thì giữ lại Hue/Saturation cũ để con trỏ không nhảy lung tung. */
function rgbToHsv(rgb: Vec3, prev: Vec3): Vec3 {
  const [r, g, b] = rgb;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const v = max;
  if (max <= 0) return [prev[0], prev[1], 0];
  const s = d / max;
  if (d <= 1e-9) return [prev[0], 0, v];
  let h: number;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h /= 6;
  if (h < 0) h += 1;
  return [h, s, v];
}

/** hex sRGB → RGB trong không gian đang hiển thị. */
function toDisplay(rgb: Vec3, space: Space): Vec3 {
  return space === "linear" ? [srgbToLinear(rgb[0]), srgbToLinear(rgb[1]), srgbToLinear(rgb[2])] : rgb;
}

/** RGB trong không gian đang hiển thị → hex sRGB. */
function hexFromHsv(hsv: Vec3, space: Space): string {
  const rgb = hsvToRgb(hsv[0], hsv[1], hsv[2]);
  return rgbToHex(space === "linear" ? [linearToSrgb(rgb[0]), linearToSrgb(rgb[1]), linearToSrgb(rgb[2])] : rgb);
}

function hsvFromHex(hex: string, space: Space, prev: Vec3): Vec3 {
  const rgb = hexToRgb(hex);
  return rgb ? rgbToHsv(toDisplay(rgb, space), prev) : prev;
}

/** Màu CSS của một điểm (h, s, v) trong không gian đang hiển thị. */
function cssOf(h: number, s: number, v: number, space: Space): string {
  return hexFromHsv([h, s, v], space);
}

/* ===== Ô số: kéo ngang để đổi, bấm một cái để gõ số ===== */

function NumField({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  disabled?: boolean;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x0: number; moved: boolean } | null>(null);
  const cancelled = useRef(false);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");

  const startEdit = () => {
    if (disabled) return;
    cancelled.current = false;
    setText(value.toFixed(3));
    setEditing(true);
  };

  const commitText = () => {
    setEditing(false);
    if (cancelled.current) return;
    const n = Number(text.replace(",", "."));
    if (Number.isFinite(n)) onChange(clamp01(n));
  };

  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (disabled || editing || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x0: e.clientX, moved: false };
  };
  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    const box = boxRef.current;
    if (!d || !box) return;
    if (!d.moved && Math.abs(e.clientX - d.x0) > 3) d.moved = true;
    if (!d.moved) return;
    const rect = box.getBoundingClientRect();
    onChange(clamp01((e.clientX - rect.left) / rect.width));
  };
  const onUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    drag.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    if (d && !d.moved) startEdit();
  };
  const onKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (disabled || editing) return;
    const step = e.shiftKey ? 0.1 : 0.01;
    if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
      e.preventDefault();
      onChange(clamp01(value - step));
    } else if (e.key === "ArrowRight" || e.key === "ArrowUp") {
      e.preventDefault();
      onChange(clamp01(value + step));
    } else if (e.key === "Enter") {
      e.preventDefault();
      startEdit();
    }
  };

  return (
    <div
      ref={boxRef}
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={1}
      aria-valuenow={Number(value.toFixed(3))}
      aria-disabled={disabled || undefined}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onKeyDown={onKey}
      className={`relative h-[22px] select-none overflow-hidden rounded-[4px] bg-slate-100 text-[11.5px] outline-none focus-visible:ring-1 focus-visible:ring-slate-900/60 ${
        disabled ? "cursor-not-allowed opacity-45" : "cursor-ew-resize hover:bg-slate-200"
      }`}
    >
      <span className="pointer-events-none absolute inset-y-0 left-0 bg-slate-300" style={{ width: `${clamp01(value) * 100}%` }} aria-hidden="true" />
      {editing ? (
        <input
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          onFocus={(e) => e.currentTarget.select()}
          onBlur={commitText}
          onPointerDown={(e) => e.stopPropagation()}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter") e.currentTarget.blur();
            else if (e.key === "Escape") {
              cancelled.current = true;
              e.currentTarget.blur();
            }
          }}
          className="relative z-10 h-full w-full border border-slate-900 bg-white px-2 text-center tabular-nums text-slate-900 outline-none"
          aria-label={label}
          inputMode="decimal"
        />
      ) : (
        <span className="pointer-events-none relative z-10 flex h-full items-center justify-between px-2 text-slate-900">
          <span>{label}</span>
          <span className="tabular-nums">{value.toFixed(3)}</span>
        </span>
      )}
    </div>
  );
}

/* ===== Nút chuyển 2 chế độ (Linear | Perceptual, RGB | HSV) ===== */

function Toggle<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex overflow-hidden rounded-[4px] bg-slate-100" role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={`h-[22px] flex-1 text-[11.5px] transition ${value === o.value ? "bg-black text-white" : "text-slate-600 hover:bg-slate-200"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ===== Bảng chỉnh màu ===== */

const WHEEL = 170;
const BAR_W = 14;

export function BlenderColorPanel({
  value,
  onChange,
  alpha,
  onAlpha,
}: {
  value: string;
  onChange: (hex: string) => void;
  alpha?: number;
  onAlpha?: (a: number) => void;
}) {
  const [space, setSpace] = useState<Space>("perceptual");
  const [model, setModel] = useState<Model>("hsv");
  const [hsv, setHsv] = useState<Vec3>(() => hsvFromHex(value, "perceptual", [0, 0, 0]));
  const [seen, setSeen] = useState(value);
  const [hexText, setHexText] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wheelRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);

  // Màu bị đổi từ bên ngoài (ví dụ chọn ô màu có sẵn) → đồng bộ lại; màu do chính bảng này phát ra thì bỏ qua.
  if (value !== seen) {
    setSeen(value);
    if (hexFromHsv(hsv, space) !== value.toLowerCase()) setHsv(hsvFromHex(value, space, hsv));
  }

  const commit = (next: Vec3) => {
    setHsv(next);
    const hex = hexFromHsv(next, space);
    if (hex !== value.toLowerCase()) onChange(hex);
  };

  const switchSpace = (s: Space) => {
    if (s === space) return;
    const hex = hexFromHsv(hsv, space);
    setSpace(s);
    setHsv(hsvFromHex(hex, s, hsv));
  };

  // Vẽ bánh xe màu (ở Value = 1) mỗi khi đổi không gian màu; độ tối do Value được phủ lên bằng một lớp đen.
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const size = Math.round(WHEEL * dpr);
    cv.width = size;
    cv.height = size;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const img = ctx.createImageData(size, size);
    const R = size / 2;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = x + 0.5 - R;
        const dy = R - (y + 0.5);
        const dist = Math.hypot(dx, dy) / R;
        const i = (y * size + x) * 4;
        if (dist > 1.02) continue;
        const ang = (Math.atan2(dy, dx) * 180) / Math.PI;
        const h = ((((270 - ang) / 360) % 1) + 1) % 1;
        const rgb = hsvToRgb(h, Math.min(1, dist), 1);
        const enc: Vec3 = space === "linear" ? [linearToSrgb(rgb[0]), linearToSrgb(rgb[1]), linearToSrgb(rgb[2])] : rgb;
        img.data[i] = Math.round(clamp01(enc[0]) * 255);
        img.data[i + 1] = Math.round(clamp01(enc[1]) * 255);
        img.data[i + 2] = Math.round(clamp01(enc[2]) * 255);
        img.data[i + 3] = Math.round(clamp01((1.02 - dist) * R) * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
  }, [space]);

  const wheelPick = (e: ReactPointerEvent<HTMLDivElement>) => {
    const el = wheelRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const R = rect.width / 2;
    const dx = e.clientX - (rect.left + R);
    const dy = rect.top + R - e.clientY;
    const sat = Math.min(1, Math.hypot(dx, dy) / R);
    const ang = (Math.atan2(dy, dx) * 180) / Math.PI;
    const h = ((((270 - ang) / 360) % 1) + 1) % 1;
    commit([h, sat, hsv[2]]);
  };
  const barPick = (e: ReactPointerEvent<HTMLDivElement>) => {
    const el = barRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    commit([hsv[0], hsv[1], clamp01(1 - (e.clientY - rect.top) / rect.height)]);
  };

  const theta = ((270 - hsv[0] * 360) * Math.PI) / 180;
  const markX = 50 + 50 * hsv[1] * Math.cos(theta);
  const markY = 50 - 50 * hsv[1] * Math.sin(theta);

  const stops = [1, 0.875, 0.75, 0.625, 0.5, 0.375, 0.25, 0.125, 0].map((v) => cssOf(hsv[0], hsv[1], v, space)).join(",");

  const rgb = hsvToRgb(hsv[0], hsv[1], hsv[2]);
  const setChannel = (i: number, t: number) => {
    const next: Vec3 = [rgb[0], rgb[1], rgb[2]];
    next[i] = t;
    commit(rgbToHsv(next, hsv));
  };
  const setHsvChannel = (i: number, t: number) => {
    const next: Vec3 = [hsv[0], hsv[1], hsv[2]];
    next[i] = t;
    commit(next);
  };

  const hexNow = hexFromHsv(hsv, space);
  const commitHex = () => {
    const t = hexText;
    setHexText(null);
    if (t === null) return;
    const rgbIn = hexToRgb(t);
    if (!rgbIn) return;
    const hx = rgbToHex(rgbIn);
    setHsv(hsvFromHex(hx, space, hsv));
    if (hx !== value.toLowerCase()) onChange(hx);
  };

  return (
    <div className="w-[216px] select-none space-y-2 rounded-lg border border-slate-200 bg-white p-[10px] text-slate-900 shadow-2xl">
      <div className="flex items-start gap-3">
        <div className="relative shrink-0" style={{ width: WHEEL, height: WHEEL }}>
          <div
            ref={wheelRef}
            role="application"
            aria-label="Bánh xe màu (Hue và Saturation)"
            className="absolute inset-0 touch-none cursor-crosshair overflow-hidden rounded-full"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              wheelPick(e);
            }}
            onPointerMove={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) wheelPick(e);
            }}
            onPointerUp={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
            }}
          >
            <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
            <span className="pointer-events-none absolute inset-0 bg-black" style={{ opacity: 1 - hsv[2] }} aria-hidden="true" />
          </div>
          <span
            className="pointer-events-none absolute h-[13px] w-[13px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white shadow-[0_0_0_1px_rgba(0,0,0,0.85)]"
            style={{ left: `${markX}%`, top: `${markY}%` }}
            aria-hidden="true"
          />
        </div>

        <div
          ref={barRef}
          role="application"
          aria-label="Thanh Value (độ sáng)"
          className="relative shrink-0 touch-none cursor-ns-resize rounded-[3px] border border-slate-300"
          style={{ width: BAR_W, height: WHEEL, background: `linear-gradient(to bottom, ${stops})` }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            barPick(e);
          }}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) barPick(e);
          }}
          onPointerUp={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
          }}
        >
          <span
            className="pointer-events-none absolute -left-[3px] -right-[3px] h-[6px] -translate-y-1/2 rounded-[2px] border border-black/80 bg-white"
            style={{ top: `${(1 - hsv[2]) * 100}%` }}
            aria-hidden="true"
          />
        </div>
      </div>

      <Toggle
        value={space}
        onChange={switchSpace}
        options={[
          { value: "linear", label: "Linear" },
          { value: "perceptual", label: "Perceptual" },
        ]}
      />
      <Toggle
        value={model}
        onChange={setModel}
        options={[
          { value: "rgb", label: "RGB" },
          { value: "hsv", label: "HSV" },
        ]}
      />

      <div className="space-y-px">
        {model === "hsv" ? (
          <>
            <NumField label="Hue" value={hsv[0]} onChange={(t) => setHsvChannel(0, t)} />
            <NumField label="Saturation" value={hsv[1]} onChange={(t) => setHsvChannel(1, t)} />
            <NumField label="Value" value={hsv[2]} onChange={(t) => setHsvChannel(2, t)} />
          </>
        ) : (
          <>
            <NumField label="Red" value={clamp01(rgb[0])} onChange={(t) => setChannel(0, t)} />
            <NumField label="Green" value={clamp01(rgb[1])} onChange={(t) => setChannel(1, t)} />
            <NumField label="Blue" value={clamp01(rgb[2])} onChange={(t) => setChannel(2, t)} />
          </>
        )}
        <NumField label="Alpha" value={alpha ?? 1} onChange={(t) => onAlpha?.(t)} disabled={!onAlpha} />
      </div>

      <label className="flex items-center gap-2 text-[11.5px] text-slate-500">
        <span className="w-7 shrink-0">Hex</span>
        <input
          value={hexText ?? hexNow}
          onChange={(e) => setHexText(e.target.value)}
          onBlur={commitHex}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter") e.currentTarget.blur();
            else if (e.key === "Escape") {
              setHexText(null);
              e.currentTarget.blur();
            }
          }}
          spellCheck={false}
          maxLength={7}
          className="h-[22px] min-w-0 flex-1 rounded-[4px] bg-slate-100 px-2 text-center uppercase tabular-nums text-slate-900 outline-none focus:ring-1 focus:ring-slate-900"
          aria-label="Mã màu hex"
        />
      </label>
    </div>
  );
}

/* ===== Ô màu bấm để mở bảng (thay cho <input type="color">) ===== */

export function StudioColorSwatch({
  value,
  onChange,
  label,
  className = "",
  fill = true,
  alpha,
  onAlpha,
}: {
  value: string;
  onChange: (hex: string) => void;
  label: string;
  className?: string;
  /** false: không tô màu nền của nút (dùng khi nút có nền riêng, ví dụ vòng cầu vồng "Màu khác"). */
  fill?: boolean;
  alpha?: number;
  onAlpha?: (a: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!open) return;
    const btn = btnRef.current;
    const panel = panelRef.current;
    if (!btn || !panel) return;
    const r = btn.getBoundingClientRect();
    const w = panel.offsetWidth;
    const h = panel.offsetHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let left = r.right - w;
    if (left < 8) left = Math.min(r.left, vw - w - 8);
    left = Math.max(8, Math.min(left, vw - w - 8));
    let top = r.bottom + 6;
    if (top + h > vh - 8) top = r.top - h - 6;
    top = Math.max(8, Math.min(top, vh - h - 8));
    setPos({ left, top });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node | null;
      if (t && (panelRef.current?.contains(t) || btnRef.current?.contains(t))) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if ((e.target as HTMLElement | null)?.tagName === "INPUT" && panelRef.current?.contains(e.target as Node)) return; // Esc trong ô gõ chỉ huỷ ô đó
      setOpen(false);
    };
    const onScroll = (e: Event) => {
      const t = e.target as Node | null;
      if (t && panelRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onResize = () => setOpen(false);
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
    };
  }, [open]);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        title={label}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          setPos(null);
          setOpen((o) => !o);
        }}
        className={`cursor-pointer ${className}`}
        style={fill ? { backgroundColor: value } : undefined}
      />
      {open &&
        createPortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-label={label}
            className="fixed"
            style={{ left: pos?.left ?? 0, top: pos?.top ?? 0, zIndex: 100000, visibility: pos ? "visible" : "hidden" }}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
          >
            <BlenderColorPanel value={value} onChange={onChange} alpha={alpha} onAlpha={onAlpha} />
          </div>,
          document.body,
        )}
    </>
  );
}
