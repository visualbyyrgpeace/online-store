"use client";

/**
 * KHUNG CĂN ẢNH NHÃN (UV) của 3D Studio.
 *
 * Khung trắng ở giữa = toàn bộ vùng UV của nhãn chai (đúng tỉ lệ). Ảnh thiết kế nằm trong một
 * hộp chọn có 8 điểm kéo: kéo thân để di chuyển, kéo điểm để phóng to / thu nhỏ, có thể kéo lệch
 * ra ngoài khung (phần ngoài khung hiện mờ và sẽ bị cắt). Toạ độ tính theo % của khung UV, giống
 * các ô X / Y / Chiều rộng / Chiều cao bên dưới.
 */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { StudioColorSwatch } from "@/components/studio-3d-color-picker";

export type Rect = { x: number; y: number; w: number; h: number };
type Handle = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

const MARGIN = 0.2; // vùng xám quanh khung, tính theo cạnh khung (mỗi phía)
const MIN = 2; // kích thước nhỏ nhất (% khung)
const MAX = 1000;
const SNAP_PX = 6;
export const LABEL_OUT_PX = 3072; // cạnh dài của ảnh nhãn xuất ra làm texture

const round1 = (n: number) => Math.round(n * 10) / 10;
const fmt = (n: number) => round1(n).toFixed(1).replace(".", ",");

/** Cạnh trong khung: ảnh nằm gọn trong khung, giữ tỉ lệ, căn giữa. */
export function fitRect(frameAspect: number, imgAspect: number, mode: "contain" | "cover" | "stretch"): Rect {
  if (mode === "stretch") return { x: 0, y: 0, w: 100, h: 100 };
  const wide = imgAspect > frameAspect;
  const useWidth = mode === "contain" ? wide : !wide;
  const w = useWidth ? 100 : (100 * imgAspect) / frameAspect;
  const h = useWidth ? (100 * frameAspect) / imgAspect : 100;
  return { x: (100 - w) / 2, y: (100 - h) / 2, w, h };
}

/** Vẽ ảnh vào khung UV theo vị trí đã căn → canvas dùng làm texture của nhãn. */
export function composeLabel(src: HTMLCanvasElement, frameAspect: number, r: Rect, bg: string, longSide = LABEL_OUT_PX): HTMLCanvasElement {
  const W = frameAspect >= 1 ? longSide : Math.round(longSide * frameAspect);
  const H = frameAspect >= 1 ? Math.round(longSide / frameAspect) : longSide;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d");
  if (!ctx) return src;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, (r.x / 100) * W, (r.y / 100) * H, (r.w / 100) * W, (r.h / 100) * H);
  return c;
}

function resize(id: Handle, r0: Rect, dx: number, dy: number, keep: boolean): Rect {
  const hasW = id.includes("w");
  const hasE = id.includes("e");
  const hasN = id.includes("n");
  const hasS = id.includes("s");
  let w = r0.w;
  let h = r0.h;
  if (hasE) w = r0.w + dx;
  if (hasW) w = r0.w - dx;
  if (hasS) h = r0.h + dy;
  if (hasN) h = r0.h - dy;
  w = Math.min(MAX, Math.max(MIN, w));
  h = Math.min(MAX, Math.max(MIN, h));
  if (keep) {
    const r = r0.w / r0.h;
    const horiz = hasE || hasW;
    const vert = hasN || hasS;
    if (horiz && vert) {
      const s = Math.max(w / r0.w, h / r0.h);
      w = r0.w * s;
      h = r0.h * s;
    } else if (horiz) h = w / r;
    else w = h * r;
    if (w < MIN) {
      w = MIN;
      h = w / r;
    }
    if (h < MIN) {
      h = MIN;
      w = h * r;
    }
  }
  const x = hasW ? r0.x + r0.w - w : hasE ? r0.x : r0.x + (r0.w - w) / 2;
  const y = hasN ? r0.y + r0.h - h : hasS ? r0.y : r0.y + (r0.h - h) / 2;
  return { x, y, w, h };
}

const HANDLES: { id: Handle; left: string; top: string; cursor: string }[] = [
  { id: "nw", left: "0%", top: "0%", cursor: "nwse-resize" },
  { id: "n", left: "50%", top: "0%", cursor: "ns-resize" },
  { id: "ne", left: "100%", top: "0%", cursor: "nesw-resize" },
  { id: "e", left: "100%", top: "50%", cursor: "ew-resize" },
  { id: "se", left: "100%", top: "100%", cursor: "nwse-resize" },
  { id: "s", left: "50%", top: "100%", cursor: "ns-resize" },
  { id: "sw", left: "0%", top: "100%", cursor: "nesw-resize" },
  { id: "w", left: "0%", top: "50%", cursor: "ew-resize" },
];

function NumField({ label, value, onCommit, disabled }: { label: string; value: number; onCommit: (n: number) => void; disabled?: boolean }) {
  const [txt, setTxt] = useState(fmt(value));
  const focus = useRef(false);
  useEffect(() => {
    if (!focus.current) setTxt(fmt(value));
  }, [value]);
  return (
    <label className="flex w-[84px] flex-col gap-0.5 text-[11px] font-medium uppercase tracking-wide text-slate-500">
      <span className="truncate">{label}</span>
      <span className="text-[10px] normal-case text-slate-400">%</span>
      <input
        inputMode="decimal"
        value={txt}
        disabled={disabled}
        onFocus={() => (focus.current = true)}
        onBlur={() => {
          focus.current = false;
          setTxt(fmt(value));
        }}
        onChange={(e) => {
          setTxt(e.target.value);
          const n = parseFloat(e.target.value.replace(",", "."));
          if (Number.isFinite(n)) onCommit(n);
        }}
        className="h-10 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-sm font-normal normal-case tracking-normal text-slate-800 outline-none focus:border-slate-900 disabled:opacity-50"
      />
    </label>
  );
}

const chip =
  "inline-flex h-10 items-center justify-center rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 transition hover:border-slate-900 disabled:cursor-not-allowed disabled:opacity-50";

export function LabelPlacer({
  aspect,
  src,
  imgW,
  imgH,
  name,
  rect,
  onChange,
  bg,
  onBg,
}: {
  aspect: number; // rộng / cao của khung UV
  src: string;
  imgW: number;
  imgH: number;
  name: string;
  rect: Rect;
  onChange: (r: Rect) => void;
  bg: string;
  onBg: (hex: string) => void;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ mode: "move" | Handle; sx: number; sy: number; r0: Rect } | null>(null);
  const [lock, setLock] = useState(true);
  const [guides, setGuides] = useState<{ v: number[]; h: number[] }>({ v: [], h: [] });

  const imgAspect = imgW / imgH;
  const total = 1 + 2 * MARGIN;
  const inset = (MARGIN / total) * 100; // % của stage
  const frameSpan = (1 / total) * 100;
  const toStage = (v: number) => inset + (v / 100) * frameSpan; // % khung → % stage
  const sizeToStage = (v: number) => (v / 100) * frameSpan;
  const ratio = useMemo(() => rect.w / rect.h, [rect.w, rect.h]);

  /** Chuyển pixel màn hình sang % khung UV. */
  const frameDelta = (px: number, py: number) => {
    const b = stage.current?.getBoundingClientRect();
    if (!b || !b.width) return { dx: 0, dy: 0, fw: 1 };
    const fw = b.width / total;
    const fh = b.height / total;
    return { dx: (px / fw) * 100, dy: (py / fh) * 100, fw };
  };

  const begin = (mode: "move" | Handle) => (e: PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { mode, sx: e.clientX, sy: e.clientY, r0: rect };
  };

  const snapAxis = (start: number, size: number, thresh: number, guideList: number[]) => {
    // thử khớp cạnh trái/giữa/phải với 0 / 50 / 100
    let best = { d: thresh + 1, shift: 0, at: 0 };
    for (const target of [0, 50, 100]) {
      for (const pos of [start, start + size / 2, start + size]) {
        const d = Math.abs(pos - target);
        if (d < best.d) best = { d, shift: target - pos, at: target };
      }
    }
    if (best.d <= thresh) {
      guideList.push(best.at);
      return start + best.shift;
    }
    return start;
  };

  const onMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const { dx, dy, fw } = frameDelta(e.clientX - d.sx, e.clientY - d.sy);
    if (d.mode === "move") {
      const gv: number[] = [];
      const gh: number[] = [];
      let x = d.r0.x + dx;
      let y = d.r0.y + dy;
      if (!e.altKey) {
        const th = (SNAP_PX / fw) * 100;
        x = snapAxis(x, d.r0.w, th, gv);
        y = snapAxis(y, d.r0.h, th, gh);
      }
      setGuides({ v: gv, h: gh });
      onChange({ ...d.r0, x, y });
    } else {
      const keep = e.shiftKey ? !lock : lock;
      setGuides({ v: [], h: [] });
      onChange(resize(d.mode, d.r0, dx, dy, keep));
    }
  };

  const end = () => {
    drag.current = null;
    setGuides({ v: [], h: [] });
  };

  const onKey = (e: KeyboardEvent) => {
    const step = e.shiftKey ? 5 : 0.5;
    const map: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const m = map[e.key];
    if (!m) return;
    e.preventDefault();
    onChange({ ...rect, x: rect.x + m[0], y: rect.y + m[1] });
  };

  const setW = (w: number) => {
    const nw = Math.min(MAX, Math.max(MIN, w));
    onChange(lock ? { ...rect, w: nw, h: nw / ratio } : { ...rect, w: nw });
  };
  const setH = (h: number) => {
    const nh = Math.min(MAX, Math.max(MIN, h));
    onChange(lock ? { ...rect, h: nh, w: nh * ratio } : { ...rect, h: nh });
  };

  const imgStyle = (r: Rect, toPct: boolean) =>
    toPct
      ? { left: `${toStage(r.x)}%`, top: `${toStage(r.y)}%`, width: `${sizeToStage(r.w)}%`, height: `${sizeToStage(r.h)}%` }
      : { left: `${r.x}%`, top: `${r.y}%`, width: `${r.w}%`, height: `${r.h}%` };

  return (
    <div>
      <div
        ref={stage}
        onPointerMove={onMove}
        onPointerUp={end}
        onPointerCancel={end}
        style={{ aspectRatio: String(aspect), width: `min(100%, calc(50vh * ${aspect}))` }}
        className="relative mx-auto touch-none select-none overflow-hidden rounded-lg bg-slate-300/70"
      >
        {/* phần ảnh nằm ngoài khung: hiện mờ */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" draggable={false} style={{ ...imgStyle(rect, true), opacity: 0.35 }} className="pointer-events-none absolute object-fill" />

        {/* khung UV (cắt ảnh) */}
        <div
          className="absolute overflow-hidden shadow-sm ring-1 ring-slate-400"
          style={{ left: `${inset}%`, top: `${inset}%`, width: `${frameSpan}%`, height: `${frameSpan}%`, background: bg }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt="Ảnh nhãn" draggable={false} style={imgStyle(rect, false)} className="pointer-events-none absolute object-fill" />
          {guides.v.map((g) => (
            <div key={`v${g}`} className="pointer-events-none absolute inset-y-0 w-px bg-fuchsia-500" style={{ left: `${g}%` }} />
          ))}
          {guides.h.map((g) => (
            <div key={`h${g}`} className="pointer-events-none absolute inset-x-0 h-px bg-fuchsia-500" style={{ top: `${g}%` }} />
          ))}
        </div>

        {/* hộp chọn + 8 điểm kéo */}
        <div
          tabIndex={0}
          role="group"
          aria-label="Ảnh nhãn: kéo để di chuyển, dùng phím mũi tên để nhích"
          onPointerDown={begin("move")}
          onKeyDown={onKey}
          className="absolute cursor-move border border-blue-500 outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
          style={imgStyle(rect, true)}
        >
          {HANDLES.map((h) => (
            <span
              key={h.id}
              onPointerDown={begin(h.id)}
              style={{ left: h.left, top: h.top, cursor: h.cursor }}
              className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 border border-blue-500 bg-white"
            />
          ))}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-end gap-2">
        <label className="flex min-w-[120px] flex-1 flex-col gap-0.5 text-[11px] font-medium uppercase tracking-wide text-slate-500">
          Tên
          <span className="text-[10px]">&nbsp;</span>
          <input readOnly value={name} title={name} className="h-10 w-full truncate rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-sm font-normal normal-case tracking-normal text-slate-700 outline-none" />
        </label>
        <NumField label="X" value={rect.x} onCommit={(x) => onChange({ ...rect, x })} />
        <NumField label="Y" value={rect.y} onCommit={(y) => onChange({ ...rect, y })} />
        <NumField label="Chiều rộng" value={rect.w} onCommit={setW} />
        <NumField label="Chiều cao" value={rect.h} onCommit={setH} />
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" className={chip} onClick={() => onChange(fitRect(aspect, imgAspect, "contain"))} title="Ảnh nằm gọn trong khung, giữ tỉ lệ">
          Vừa vặn
        </button>
        <button type="button" className={chip} onClick={() => onChange(fitRect(aspect, imgAspect, "cover"))} title="Ảnh phủ kín khung, giữ tỉ lệ (có thể bị cắt mép)">
          Điền
        </button>
        <button type="button" className={chip} onClick={() => onChange(fitRect(aspect, imgAspect, "stretch"))} title="Kéo giãn đúng bằng khung (có thể bị méo)">
          Kéo giãn
        </button>
        <label className="ml-1 flex items-center gap-2 text-xs font-medium text-slate-600">
          <input type="checkbox" checked={lock} onChange={(e) => setLock(e.target.checked)} className="h-4 w-4 accent-black" />
          Giữ tỉ lệ
        </label>
        <label className="ml-auto flex items-center gap-2 text-xs font-medium text-slate-600" title="Màu phần khung không có ảnh">
          Nền khung
          <StudioColorSwatch value={bg} onChange={onBg} label="Nền khung" className="h-8 w-9 rounded-lg border border-slate-200" />
        </label>
      </div>
      <p className="mt-2 text-[11px] leading-snug text-slate-500">
        Kéo ảnh để di chuyển (tự hít vào mép và giữa khung, giữ Alt để tắt), kéo 8 điểm để đổi cỡ (giữ Shift để đổi chế độ giữ tỉ lệ), phím mũi tên để nhích. Phần ngoài khung sẽ bị cắt.
      </p>
    </div>
  );
}
