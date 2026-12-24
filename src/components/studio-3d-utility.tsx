"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type DragEvent, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode, type WheelEvent as ReactWheelEvent } from "react";
import { CubeLoader } from "@/components/cube-loader";
import { StudioColorSwatch } from "@/components/studio-3d-color-picker";
import {
  DEFAULT_ADJUST,
  EXPORT_SAMPLES,
  EXPORT_SIZES,
  adjustImage,
  applyWater,
  buildOutline,
  collectParts,
  densityFactor,
  disposeModel,
  exportFileName,
  fetchAsBlobUrl,
  fetchConfigOnce,
  findPartIds,
  flyTo,
  friendlyLoadError,
  isWeakDevice,
  labelAspect,
  labelUvRegion,
  labelMeshes,
  loadViewer,
  maxRenderSize,
  pointerHitsMeshes,
  prefetchModelAssets,
  prepareImage,
  prettyName,
  readPose,
  fitToFrame,
  renderToBlob,
  replaceImage,
  resetAllParts,
  restoreImage,
  setNodeVisible,
  setPartColor,
  viewPose,
  webglAvailable,
  type Col,
  type ImageAdjust,
  type OutlineNode,
  type PartStore,
  type ViewName,
  type Viewer,
  type WaterParams,
} from "@/lib/studio-3d";
import {
  DEFAULT_CAP_FINISH,
  KIND_LABEL,
  PLAIN_FIELDS,
  TONE_LABEL,
  TUNE_FIELDS,
  TUNE_PRESETS,
  applyCapFinish,
  applyLibraryTune,
  applyLight,
  applyPlainValues,
  configMaterials,
  applyTune,
  applyTunePreset,
  buildTunes,
  captureTune,
  cleanCapFinish,
  densityFromFactor,
  extraOverFields,
  liveOf,
  readCapFinish,
  readPlain,
  resetPlain,
  resetTune,
  setPlain,
  setTuneKind,
  setTuneOver,
  setTuneParam,
  setWaterQuick,
  snapshotPlain,
  tuneInfo,
  type CapFinish,
  type FieldDef,
  type LightState,
  type PlainInfo,
  type PlainValues,
  type ToneName,
  type TuneEntry,
  type TuneInfo,
  type TuneKind,
  type TuneParams,
} from "@/lib/studio-3d-materials";
import { DEFAULT_HDRI, STUDIO_BOOTHS, STUDIO_MODELS, type StudioModel } from "@/lib/studio-3d-catalog";
import { GlbError, bakeMaterials, convertKinds, guessKinds, makeZip, packGlb, parseGlb, prepareImport, type GltfJson, type LiveMat, type MatKind, type ZipFile } from "@/lib/studio-3d-glb";
import { BoothStudio } from "@/components/studio-3d-booth";
import { PresetLibrary } from "@/components/studio-3d-presets";
import { AxisGizmo, type AxisDir } from "@/components/studio-3d-gizmo";
import { NavTools } from "@/components/studio-3d-nav";
import { LabelOutline } from "@/components/studio-3d-label-outline";
import { LensRuler } from "@/components/studio-3d-lens-ruler";
import { useAuth } from "@/hooks/use-auth";
import { recordStudioExport, type StudioExportMethod } from "@/services/studio-export-service";
import { cleanUvSvg, fetchUvAspect } from "@/lib/studio-uv-svg";
import {
  deleteStudioPreset,
  isStudioAdmin,
  listStudioPresets,
  renameStudioPreset,
  saveStudioPreset,
  type PresetCategory,
  type StudioPreset,
} from "@/services/studio-preset-service";
import { adminErrorMessage } from "@/utils/errors";
import { validateImageFile } from "@/utils/image";
import {
  CopyImageIcon,
  CubeIcon,
  DownloadIcon,
  FocusIcon,
  ImageIcon,
  LayersIcon,
  RefreshIcon,
  RotateIcon,
} from "@/components/utilities/tool-icons";

/* ---------- giao diện nhỏ dùng lại ---------- */

const btn =
  "inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-800 transition hover:border-slate-900 disabled:cursor-not-allowed disabled:opacity-50";
const btnPrimary =
  "inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-black px-4 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:bg-slate-300";

/* ===== KHUNG CĂN ẢNH NHÃN (gộp từ studio-3d-label-placer) ===== */
/**
 * KHUNG CĂN NHÃN của 3D Studio.
 *
 * Ảnh nhãn đã tải lên được CỐ ĐỊNH ở giữa vùng làm việc (không kéo, không giãn). Thứ được kéo là
 * KHUNG UV (khung "KHUNG NHÃN" có hình UV bên trong): kéo thân để dời, kéo góc để đổi cỡ giữ nguyên
 * tỉ lệ khung, kéo cạnh để chỉnh riêng từng chiều, hai ngón / lăn chuột để phóng to thu nhỏ.
 * Phần ảnh nằm trong khung UV là phần được in lên chai. Khung được phép kéo / phóng ra ngoài mép ảnh
 * (phần khung nằm ngoài ảnh được lặp lại ảnh — nối với đầu bên kia như chế độ Repeat của UV trong Blender).
 *
 * Bên trong, vị trí khung được đổi qua lại với LabelRect (vị trí ảnh trong khung UV, đơn vị % khung)
 * nên phần xuất texture / lưu phiên không phải đổi gì.
 */
type LabelRect = { x: number; y: number; w: number; h: number };
type Handle = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

const MIN = 1; // kích thước nhỏ nhất của ảnh trong khung (% khung)
const MAX = 1000;
const F_MIN = 5; // khung UV nhỏ nhất (% cạnh ảnh)
const F_MAX = 500; // khung UV lớn nhất (% cạnh ảnh) — được phép lớn hơn ảnh
const F_KEEP = 10; // phần khung tối thiểu (% cạnh ảnh) còn chạm vào ảnh để không kéo mất khung
const SNAP_PX = 6;
const PREVIEW_PX = 384; // ảnh xem trước ở cột trái
const LABEL_OUT_MAX = 8192; // cạnh dài tối đa của ảnh nhãn xuất ra làm texture (còn bị giới hạn bởi GPU)
const LABEL_OUT_MIN = 1024;

/** Cạnh trong khung: ảnh nằm gọn trong khung, giữ tỉ lệ, căn giữa. */
function fitRect(frameAspect: number, imgAspect: number, mode: "contain" | "cover" | "stretch"): LabelRect {
  if (mode === "stretch") return { x: 0, y: 0, w: 100, h: 100 };
  const wide = imgAspect > frameAspect;
  const useWidth = mode === "contain" ? wide : !wide;
  const w = useWidth ? 100 : (100 * imgAspect) / frameAspect;
  const h = useWidth ? (100 * frameAspect) / imgAspect : 100;
  return { x: (100 - w) / 2, y: (100 - h) / 2, w, h };
}

/**
 * Vẽ ảnh vào khung UV theo vị trí đã căn → canvas dùng làm texture của nhãn.
 * Kích thước texture được tính theo độ phân giải của ảnh gốc: phần ảnh nằm trong khung UV được giữ
 * ~1 điểm ảnh gốc = 1 điểm ảnh texture (không làm mờ), chỉ thu nhỏ khi vượt giới hạn maxSide (GPU).
 */
function composeLabel(src: HTMLCanvasElement, frameAspect: number, r: LabelRect, bg: string, maxSide = LABEL_OUT_MAX): HTMLCanvasElement {
  const limit = Math.max(LABEL_OUT_MIN, Math.min(LABEL_OUT_MAX, Math.floor(maxSide)));
  // Số điểm ảnh texture cần để mỗi điểm ảnh gốc có ít nhất 1 điểm: xét cả chiều rộng lẫn chiều cao.
  const needW = Math.max((src.width * 100) / r.w, ((src.height * 100) / r.h) * frameAspect);
  let W = Math.max(1, Math.round(needW));
  let H = Math.max(1, Math.round(W / frameAspect));
  const longest = Math.max(W, H);
  if (longest > limit) {
    const k = limit / longest;
    W = Math.max(1, Math.round(W * k));
    H = Math.max(1, Math.round(H * k));
  } else if (longest < LABEL_OUT_MIN) {
    const k = LABEL_OUT_MIN / longest;
    W = Math.round(W * k);
    H = Math.round(H * k);
  }
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d");
  if (!ctx) return src;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  // Lặp ảnh (wrap / repeat như UV trong Blender): phần khung UV vượt ra ngoài ảnh sẽ nối với đầu bên kia
  // của ảnh, không để lộ khoảng trắng. Mép các ô được làm tròn chung một đường nên không hở khe.
  const iMin = Math.floor((0 - r.x) / r.w) - 1;
  const iMax = Math.ceil((100 - r.x) / r.w) + 1;
  const jMin = Math.floor((0 - r.y) / r.h) - 1;
  const jMax = Math.ceil((100 - r.y) / r.h) + 1;
  const MAX_TILES = 64; // chặn trường hợp ảnh quá nhỏ so với khung
  for (let j = Math.max(jMin, -MAX_TILES); j <= Math.min(jMax, MAX_TILES); j++) {
    const y0 = Math.round(((r.y + j * r.h) / 100) * H);
    const y1 = Math.round(((r.y + (j + 1) * r.h) / 100) * H);
    if (y1 <= 0 || y0 >= H || y1 <= y0) continue;
    for (let i = Math.max(iMin, -MAX_TILES); i <= Math.min(iMax, MAX_TILES); i++) {
      const x0 = Math.round(((r.x + i * r.w) / 100) * W);
      const x1 = Math.round(((r.x + (i + 1) * r.w) / 100) * W);
      if (x1 <= 0 || x0 >= W || x1 <= x0) continue;
      ctx.drawImage(src, x0, y0, x1 - x0, y1 - y0);
    }
  }
  return c;
}

const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));

/** Vị trí ảnh trong khung UV (LabelRect) → vị trí khung UV trên ảnh (% cạnh ảnh). */
function rectToFrame(r: LabelRect): LabelRect {
  const w = 10000 / r.w;
  const h = 10000 / r.h;
  return { x: (-r.x * w) / 100, y: (-r.y * h) / 100, w, h };
}

/** Ngược lại: vị trí khung UV trên ảnh → vị trí ảnh trong khung UV. */
function frameToRect(f: LabelRect): LabelRect {
  const w = 10000 / f.w;
  const h = 10000 / f.h;
  return { x: (-f.x * w) / 100, y: (-f.y * h) / 100, w: clamp(w, MIN, MAX), h: clamp(h, MIN, MAX) };
}

/** Khung UV được kéo ra ngoài mép ảnh, chỉ giữ lại một phần nhỏ còn chạm vào ảnh để không bị mất khung. */
function clampFrame(f: LabelRect): LabelRect {
  const w = clamp(f.w, F_MIN, F_MAX);
  const h = clamp(f.h, F_MIN, F_MAX);
  const kx = Math.min(w, F_KEEP);
  const ky = Math.min(h, F_KEEP);
  return { x: clamp(f.x, kx - w, 100 - kx), y: clamp(f.y, ky - h, 100 - ky), w, h };
}

/** Phóng to / thu nhỏ khung quanh một điểm (% ảnh): điểm đó đứng yên trên màn hình. */
function scaleFrame(f: LabelRect, k: number, cx: number, cy: number): LabelRect {
  const kk = clamp(k, Math.max(F_MIN / f.w, F_MIN / f.h), Math.min(F_MAX / f.w, F_MAX / f.h));
  return clampFrame({ x: cx - (cx - f.x) * kk, y: cy - (cy - f.y) * kk, w: f.w * kk, h: f.h * kk });
}

/** Kéo điểm / cạnh của khung UV, được kéo ra ngoài mép ảnh. Góc: giữ tỉ lệ khung. Cạnh: đổi riêng một chiều. */
function resizeFrame(id: Handle, f0: LabelRect, dx: number, dy: number, keepRatio: boolean): LabelRect {
  const sx = id.includes("e") ? 1 : id.includes("w") ? -1 : 0;
  const sy = id.includes("s") ? 1 : id.includes("n") ? -1 : 0;
  const maxW = sx ? F_MAX : f0.w;
  const maxH = sy ? F_MAX : f0.h;
  let w = clamp(f0.w + sx * dx, Math.min(F_MIN, maxW), maxW);
  let h = clamp(f0.h + sy * dy, Math.min(F_MIN, maxH), maxH);
  if (keepRatio && sx && sy) {
    const sMax = Math.min(maxW / f0.w, maxH / f0.h);
    const sMin = Math.max(F_MIN / f0.w, F_MIN / f0.h);
    const s = clamp(Math.max(w / f0.w, h / f0.h), Math.min(sMin, sMax), sMax);
    w = f0.w * s;
    h = f0.h * s;
  }
  const x = sx < 0 ? f0.x + f0.w - w : f0.x;
  const y = sy < 0 ? f0.y + f0.h - h : f0.y;
  return { x, y, w, h };
}

const HANDLES: { id: Handle; left: string; top: string; cursor: string }[] = [
  { id: "nw", left: "0%", top: "0%", cursor: "nwse-resize" },
  { id: "ne", left: "100%", top: "0%", cursor: "nesw-resize" },
  { id: "se", left: "100%", top: "100%", cursor: "nwse-resize" },
  { id: "sw", left: "0%", top: "100%", cursor: "nesw-resize" },
];

type Gesture =
  | { kind: "drag"; mode: "move" | Handle; sx: number; sy: number; f0: LabelRect }
  | { kind: "pinch"; d0: number; mx0: number; my0: number; f0: LabelRect };

function LabelPlacer({
  aspect,
  src,
  imgW,
  imgH,
  rect,
  onChange,
  uv,
}: {
  uv: string | null; // khung UV (SVG) hiển thị trong khung, chỉ để canh, không in lên chai
  aspect: number; // rộng / cao của khung UV
  src: string;
  imgW: number;
  imgH: number;
  rect: LabelRect; // vị trí ảnh trong khung UV (giữ nguyên định dạng cũ)
  onChange: (r: LabelRect) => void;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const pts = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<Gesture | null>(null);
  const frameRef = useRef<LabelRect>(rectToFrame(rect));
  const [guides, setGuides] = useState<{ v: number[]; h: number[] }>({ v: [], h: [] });

  const frame = rectToFrame(rect);
  useEffect(() => {
    frameRef.current = frame;
  });

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const r = entries[0]?.contentRect;
      if (r) setBox({ w: r.width, h: r.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Ảnh nhãn cố định, vừa khít vùng làm việc (chừa viền rộng để khung UV có chỗ kéo ra ngoài).
  const pad = clamp(Math.min(box.w, box.h) * 0.12, 20, 72);
  const imgAspect = imgW / imgH;
  // Tỉ lệ (rộng / cao, tính theo % cạnh ảnh) mà khung UV phải giữ để đúng tỉ lệ UV thật → SVG và ảnh không bị méo.
  const frameRatio = aspect / imgAspect;
  const iW = Math.max(1, Math.min(box.w - 2 * pad, (box.h - 2 * pad) * imgAspect));
  const iH = iW / imgAspect;
  const iL = (box.w - iW) / 2;
  const iT = (box.h - iH) / 2;
  const ready = box.w > 0 && box.h > 0;

  const fBox = {
    left: iL + (frame.x / 100) * iW,
    top: iT + (frame.y / 100) * iH,
    width: (frame.w / 100) * iW,
    height: (frame.h / 100) * iH,
  };

  const commit = (f: LabelRect) => onChange(frameToRect(clampFrame(f)));

  /** Ép khung UV về đúng tỉ lệ UV thật (giữ điểm neo ở cạnh đối diện / giữa). */
  const lockRatio = (mode: "move" | Handle, f: LabelRect, f0: LabelRect): LabelRect => {
    if (mode.includes("e") || mode.includes("w")) {
      const h = f.w / frameRatio;
      const y = mode.includes("n") ? f0.y + f0.h - h : mode.includes("s") ? f0.y : f0.y + (f0.h - h) / 2;
      return { ...f, h, y };
    }
    const w = f.h * frameRatio;
    return { ...f, w, x: f0.x + (f0.w - w) / 2 };
  };


  // Phiên cũ / ảnh mới có thể cho khung lệch quá xa ảnh → kéo về cho còn chạm ảnh.
  useEffect(() => {
    const c = clampFrame(rectToFrame(rect));
    const f = rectToFrame(rect);
    if (Math.abs(c.x - f.x) + Math.abs(c.y - f.y) + Math.abs(c.w - f.w) + Math.abs(c.h - f.h) > 0.01) onChange(frameToRect(c));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rect.x, rect.y, rect.w, rect.h]);

  /** Hít cạnh trái / giữa / phải của khung vào mép / giữa ảnh (0 / 50 / 100). */
  const snapAxis = (start: number, size: number, thresh: number, guideList: number[]) => {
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

  const snapEdge = (v: number, thresh: number, guideList: number[]) => {
    for (const t of [0, 50, 100]) {
      if (Math.abs(v - t) <= thresh) {
        guideList.push(t);
        return t;
      }
    }
    return v;
  };

  const startPinch = () => {
    const [a, b] = [...pts.current.values()];
    if (!a || !b) return;
    gesture.current = {
      kind: "pinch",
      d0: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
      mx0: (a.x + b.x) / 2,
      my0: (a.y + b.y) / 2,
      f0: frameRef.current,
    };
  };

  const onDown = (e: ReactPointerEvent) => {
    e.preventDefault();
    stage.current?.setPointerCapture(e.pointerId);
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    stage.current?.focus({ preventScroll: true });
    if (pts.current.size === 1) {
      const h = (e.target as HTMLElement).closest("[data-h]")?.getAttribute("data-h") ?? "move";
      gesture.current = { kind: "drag", mode: h as "move" | Handle, sx: e.clientX, sy: e.clientY, f0: frameRef.current };
    } else if (pts.current.size === 2) {
      startPinch();
    }
  };

  const onMove = (e: ReactPointerEvent) => {
    if (!pts.current.has(e.pointerId)) return;
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    if (!g) return;
    const b = stage.current?.getBoundingClientRect();
    if (!b) return;

    if (g.kind === "pinch") {
      const [p, q] = [...pts.current.values()];
      if (!p || !q) return;
      const k = Math.hypot(p.x - q.x, p.y - q.y) / g.d0;
      const mx = (p.x + q.x) / 2;
      const my = (p.y + q.y) / 2;
      const cx = ((g.mx0 - b.left - iL) / iW) * 100;
      const cy = ((g.my0 - b.top - iT) / iH) * 100;
      const f = scaleFrame(g.f0, k, cx, cy);
      commit({ ...f, x: f.x + ((mx - g.mx0) / iW) * 100, y: f.y + ((my - g.my0) / iH) * 100 });
      return;
    }

    const dx = ((e.clientX - g.sx) / iW) * 100;
    const dy = ((e.clientY - g.sy) / iH) * 100;
    const thX = (SNAP_PX / iW) * 100;
    const thY = (SNAP_PX / iH) * 100;
    const snap = !e.altKey; // giữ Alt để tắt hít
    const gv: number[] = [];
    const gh: number[] = [];
    if (g.mode === "move") {
      let x = g.f0.x + dx;
      let y = g.f0.y + dy;
      if (snap) {
        x = snapAxis(x, g.f0.w, thX, gv);
        y = snapAxis(y, g.f0.h, thY, gh);
      }
      setGuides({ v: gv, h: gh });
      commit({ ...g.f0, x, y });
    } else {
      const corner = g.mode.length === 2;
      let f = resizeFrame(g.mode, g.f0, dx, dy, corner && e.shiftKey); // góc cũng kéo tự do; giữ Shift mới khóa tỉ lệ
      const lock = e.shiftKey; // kéo tự do; giữ Shift để khóa đúng tỉ lệ UV
      if (snap && !corner) {
        if (g.mode.includes("e")) {
          const right = snapEdge(f.x + f.w, thX, gv);
          f = { ...f, w: Math.max(F_MIN, right - f.x) };
        } else if (g.mode.includes("w")) {
          const left = snapEdge(f.x, thX, gv);
          f = { ...f, w: Math.max(F_MIN, f.x + f.w - left), x: left };
        }
        if (g.mode.includes("s")) {
          const bottom = snapEdge(f.y + f.h, thY, gh);
          f = { ...f, h: Math.max(F_MIN, bottom - f.y) };
        } else if (g.mode.includes("n")) {
          const top = snapEdge(f.y, thY, gh);
          f = { ...f, h: Math.max(F_MIN, f.y + f.h - top), y: top };
        }
      }
      if (lock) f = lockRatio(g.mode, f, g.f0);
      setGuides({ v: gv, h: gh });
      commit(f);
    }
  };

  const onUp = (e: ReactPointerEvent) => {
    pts.current.delete(e.pointerId);
    setGuides({ v: [], h: [] });
    const n = pts.current.size;
    if (n === 0) gesture.current = null;
    else if (n === 1) {
      const p = [...pts.current.values()][0]!;
      gesture.current = { kind: "drag", mode: "move", sx: p.x, sy: p.y, f0: frameRef.current };
    } else startPinch();
  };

  const onWheel = (e: ReactWheelEvent) => {
    const b = stage.current?.getBoundingClientRect();
    if (!b) return;
    const cx = ((e.clientX - b.left - iL) / iW) * 100;
    const cy = ((e.clientY - b.top - iT) / iH) * 100;
    commit(scaleFrame(frame, Math.exp(e.deltaY * 0.0015), cx, cy));
  };

  const onKey = (e: ReactKeyboardEvent) => {
    const step = e.shiftKey ? 5 : 0.5;
    const map: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const m = map[e.key];
    if (!m) return;
    e.preventDefault();
    commit({ ...frame, x: frame.x + m[0], y: frame.y + m[1] });
  };

  const dot = "block border-2 border-blue-500 bg-white shadow";

  return (
    <div className="relative h-full min-h-0">
      <div
        ref={stage}
        tabIndex={0}
        role="application"
        aria-label="UV editor: ảnh nhãn đứng yên, kéo khung UV để khớp với nhãn, kéo các điểm để đổi cỡ, hai ngón hoặc lăn chuột để phóng to thu nhỏ, phím mũi tên để nhích"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onWheel={onWheel}
        onKeyDown={onKey}
        className="relative h-full min-h-[240px] w-full cursor-move touch-none select-none overflow-hidden rounded-2xl bg-slate-200 outline-none"
      >
        {ready && (
          <>
            {/* ảnh nhãn: cố định */}
            {/* ảnh nhãn: cố định, chỉ hiện một bản (phần lặp ra ngoài ảnh chỉ áp dụng khi xuất texture, không vẽ trên giao diện) */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt="Ảnh nhãn" draggable={false} style={{ left: iL, top: iT, width: iW, height: iH }} className="pointer-events-none absolute max-w-none object-fill" />

            {/* KHUNG UV: phần nằm trong khung được in lên chai, phần ngoài khung bị làm mờ */}
            <div
              className="pointer-events-none absolute overflow-hidden rounded-[2px] shadow-[0_0_0_2px_#3b82f6,0_0_0_9999px_rgba(15,23,42,0.45)]"
              style={fBox}
            >
              {uv ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={uv} alt="" draggable={false} className="absolute inset-0 h-full w-full max-w-none object-fill" />
              ) : (
                <>
                  <div className="absolute inset-y-0 left-1/2 w-px bg-sky-500/40" />
                  <div className="absolute inset-x-0 top-1/2 h-px bg-sky-500/40" />
                </>
              )}
            </div>

            {/* đường gióng khi hít vào mép / giữa ảnh */}
            {guides.v.map((g) => (
              <div key={`v${g}`} className="pointer-events-none absolute inset-y-0 w-px bg-fuchsia-500" style={{ left: iL + (g / 100) * iW }} />
            ))}
            {guides.h.map((g) => (
              <div key={`h${g}`} className="pointer-events-none absolute inset-x-0 h-px bg-fuchsia-500" style={{ top: iT + (g / 100) * iH }} />
            ))}

            <span className="pointer-events-none absolute rounded-md bg-blue-600 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-white" style={{ left: fBox.left + 6, top: Math.max(4, fBox.top - 22) }}>
              KHUNG UV
            </span>

            {/* khung UV: vùng kéo + điểm kéo */}
            <div data-h="move" className="absolute" style={fBox}>
              {(["n", "s"] as const).map((id) => (
                <div
                  key={id}
                  data-h={id}
                  style={{ left: "50%", top: id === "n" ? "0%" : "100%", width: Math.max(28, fBox.width - 56), height: 28, cursor: "ns-resize" }}
                  className="absolute grid -translate-x-1/2 -translate-y-1/2 place-items-center"
                >
                  <span className={`${dot} h-2 w-6 rounded-full`} />
                </div>
              ))}
              {(["w", "e"] as const).map((id) => (
                <div
                  key={id}
                  data-h={id}
                  style={{ top: "50%", left: id === "w" ? "0%" : "100%", height: Math.max(28, fBox.height - 56), width: 28, cursor: "ew-resize" }}
                  className="absolute grid -translate-x-1/2 -translate-y-1/2 place-items-center"
                >
                  <span className={`${dot} h-6 w-2 rounded-full`} />
                </div>
              ))}
              {HANDLES.map((h) => (
                <div
                  key={h.id}
                  data-h={h.id}
                  style={{ left: h.left, top: h.top, cursor: h.cursor }}
                  className="absolute grid h-10 w-10 -translate-x-1/2 -translate-y-1/2 place-items-center"
                >
                  <span className={`${dot} h-3.5 w-3.5 rounded-[4px]`} />
                </div>
              ))}
            </div>
          </>
        )}

      </div>
    </div>
  );
}

const BG_COLORS = ["#ffffff", "#e9e9ec", "#f5efe6", "#dfe9f3", "#fde7e0", "#1f2937"];

const VIEWS: { id: ViewName; label: string }[] = [
  { id: "front", label: "Trước" },
  { id: "angle", label: "Nghiêng" },
  { id: "back", label: "Sau" },
  { id: "top", label: "Trên" },
];

/* ===== NHẬP GLB MỚI (chỉ admin) ===== */

type AdminSession = {
  fileName: string;
  slug: string;
  name: string;
  json: GltfJson;
  bin: Uint8Array | null;
  cfg: Record<string, unknown>;
  labelMesh: string;
  capMesh: string;
  sizeMb: number;
  /** Khung UV (SVG đã làm sạch) đi cùng gói chai; null = không có. */
  uv: string | null;
};

const slugify = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "chai-moi";

const foldText = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase();

/** Tên nút trong GLB sau khi Three.js làm sạch (khoảng trắng thành "_", bỏ ký tự đặc biệt). */
const sanitizeNodeName = (n: string) => n.replace(/\s/g, "_").replace(/[\[\]./:]/g, "");

function outlineNames(nodes: OutlineNode[]): string[] {
  const out: string[] = [];
  const walk = (ns: OutlineNode[]) => {
    for (const n of ns) {
      if (n.kind === "material") continue;
      out.push(n.name);
      walk(n.children);
    }
  };
  walk(nodes);
  return [...new Set(out)];
}

const B_INPUT = "h-6 w-full min-w-0 rounded-[5px] border border-slate-300 bg-white px-2 text-[11.5px] text-slate-900 outline-none focus:border-slate-900 disabled:cursor-not-allowed disabled:opacity-40";

/* ===== GIAO DIỆN KIỂU BLENDER (bảng Properties bên phải) ===== */

const B_ROW = "grid grid-cols-[5.25rem_minmax(0,1fr)] items-center gap-x-2";
const B_LABEL = "truncate text-right text-[11.5px] text-slate-500";
const B_BTN =
  "inline-flex h-6 w-full min-w-0 items-center justify-center gap-1.5 rounded-[5px] bg-slate-100 px-2 text-[11.5px] font-medium text-slate-800 transition hover:bg-slate-200 focus-visible:outline focus-visible:outline-1 focus-visible:outline-slate-900/60 disabled:cursor-not-allowed disabled:opacity-40";

/** Panel gập được (như Transform / Relations trong Blender). */
function BPanel({ title, aside, defaultOpen = true, nested = false, children }: { title: string; aside?: ReactNode; defaultOpen?: boolean; nested?: boolean; children: ReactNode }) {
  return (
    <details open={defaultOpen} className={`group overflow-hidden rounded-lg border border-slate-200 bg-white ${nested ? "" : "mb-2 last:mb-0"}`}>
      <summary
        className={`flex cursor-pointer list-none select-none items-center gap-1.5 px-2 text-[12px] font-semibold text-slate-900 [&::-webkit-details-marker]:hidden ${
          nested ? "h-6 bg-slate-50 hover:bg-slate-100" : "h-7 bg-slate-50 hover:bg-slate-100"
        }`}
      >
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0 text-slate-400 transition group-open:rotate-90" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m9 6 6 6-6 6" />
        </svg>
        <span className="min-w-0 flex-1 truncate">{title}</span>
        {aside}
      </summary>
      <div className="space-y-1.5 px-2 py-2.5">{children}</div>
    </details>
  );
}

/** Một hàng: nhãn căn phải bên trái, ô giá trị bên phải. */
function BRow({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <div className={B_ROW}>
      <span className={B_LABEL}>{label}</span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** Thanh trượt dạng ô có phần tô xanh, số ở giữa (như thanh Factor của Blender). */
function BSlider({ label, value, min, max, step, display, onChange }: { label: string; value: number; min: number; max: number; step: number; display: string; onChange: (v: number) => void }) {
  const pct = max > min ? Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100)) : 0;
  return (
    <div className={B_ROW}>
      <span className={B_LABEL} title={label}>
        {label}
      </span>
      <label className="relative block h-6 overflow-hidden rounded-[5px] bg-slate-100 transition hover:bg-slate-200 has-[:focus-visible]:outline has-[:focus-visible]:outline-1 has-[:focus-visible]:outline-slate-900/60">
        <span className="pointer-events-none absolute inset-y-0 left-0 bg-slate-300" style={{ width: `${pct}%` }} aria-hidden="true" />
        <span className="pointer-events-none relative z-10 grid h-full select-none place-items-center text-[11.5px] tabular-nums text-slate-900">{display}</span>
        <input
          type="range"
          aria-label={label}
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="absolute inset-0 z-20 m-0 h-full w-full cursor-ew-resize touch-pan-y opacity-0"
        />
      </label>
    </div>
  );
}

function BCheck({ label, checked, disabled, onChange }: { label: string; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className={`${B_ROW} cursor-pointer has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-45`}>
      <span />
      <span className="flex min-w-0 items-center gap-2 text-[11.5px] text-slate-800">
        <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
        <span className="grid h-3.5 w-3.5 shrink-0 place-items-center rounded-[3px] border border-slate-300 bg-white text-white peer-checked:border-black peer-checked:bg-black peer-focus-visible:outline peer-focus-visible:outline-1 peer-focus-visible:outline-slate-900/60 [&>svg]:opacity-0 peer-checked:[&>svg]:opacity-100">
          <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m5 12 5 5 9-10" />
          </svg>
        </span>
        <span className="truncate">{label}</span>
      </span>
    </label>
  );
}

/** Nhóm nút chọn một giá trị, dính liền nhau (enum dạng expand của Blender). */
function BSeg<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string; disabled?: boolean; title?: string }[]; onChange: (v: T) => void }) {
  return (
    <div className={B_ROW}>
      <span className={B_LABEL} title={label}>
        {label}
      </span>
      <div role="radiogroup" aria-label={label} className="flex gap-px">
        {options.map((o) => (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            disabled={o.disabled}
            title={o.title}
            onClick={() => onChange(o.value)}
            className={`h-6 min-w-0 flex-1 truncate px-1.5 text-[11.5px] transition first:rounded-l-[5px] last:rounded-r-[5px] focus-visible:outline focus-visible:outline-1 focus-visible:outline-slate-900/60 disabled:cursor-not-allowed disabled:opacity-40 ${
              value === o.value ? "bg-black text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function BSwatch({ color, label, active, onClick }: { color: string; label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      onClick={onClick}
      className={`h-5 w-5 rounded-[4px] border transition hover:scale-110 ${active ? "border-black ring-1 ring-black" : "border-slate-300"}`}
      style={{ background: color }}
    />
  );
}

function BColorPick({ value, onChange, label, alpha, onAlpha }: { value: string; onChange: (hex: string) => void; label: string; alpha?: number; onAlpha?: (a: number) => void }) {
  return (
    <StudioColorSwatch value={value} onChange={onChange} label={label} alpha={alpha} onAlpha={onAlpha} fill={false} className="block h-5 w-5 overflow-hidden rounded-[4px] border border-slate-300 bg-[conic-gradient(red,yellow,lime,aqua,blue,magenta,red)]" />
  );
}

/* ---------- bảng chỉnh sâu một vật liệu (nước / nhựa / thủy tinh) ---------- */

const fmt = (v: number, step: number) => v.toFixed(step < 0.01 ? 3 : step < 0.1 ? 2 : 1);

/* ---------- bảng thuộc tính vật liệu: MỘT danh sách dài, chỉ gom các thuộc tính liên quan ---------- */

type PropVal = number | string | boolean;

/** Một hiệu ứng thêm / gỡ được: gồm vài thuộc tính đi cùng nhau. */
type Fx = {
  id: string;
  label: string;
  keys: string[];
  /** Giá trị đặt khi bấm "thêm". */
  init: Record<string, PropVal>;
  /** Giá trị đặt khi bấm "gỡ" (về trạng thái không có hiệu ứng). */
  off: Record<string, PropVal>;
  active: (get: (k: string) => unknown) => boolean;
};

const gnum = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const FX_COAT: Fx = { id: "coat", label: "Lớp bóng (clearcoat)", keys: ["clearcoat", "clearcoatRoughness"], init: { clearcoat: 0.6, clearcoatRoughness: 0.08 }, off: { clearcoat: 0, clearcoatRoughness: 0 }, active: (g) => gnum(g("clearcoat")) > 0 };
const FX_SHEEN: Fx = { id: "sheen", label: "Sheen (bề mặt mềm)", keys: ["sheen"], init: { sheen: 0.5 }, off: { sheen: 0 }, active: (g) => gnum(g("sheen")) > 0 };
const FX_TRANS_TUNE: Fx = { id: "trans", label: "Xuyên sáng (độ trong)", keys: ["transmission", "thickness", "absorb", "ior"], init: { transmission: 1 }, off: { transmission: 0 }, active: (g) => gnum(g("transmission")) > 0 };
const FX_TRANS_PLAIN: Fx = { id: "trans", label: "Xuyên sáng (độ trong)", keys: ["transmission", "ior", "dispersion"], init: { transmission: 0.8 }, off: { transmission: 0 }, active: (g) => gnum(g("transmission")) > 0 };
const FX_EMIT: Fx = {
  id: "emit",
  label: "Phát sáng",
  keys: ["emissive", "emissiveIntensity"],
  init: { emissive: "#ffffff", emissiveIntensity: 1 },
  off: { emissive: "#000000", emissiveIntensity: 1 },
  active: (g) => typeof g("emissive") === "string" && String(g("emissive")).toLowerCase() !== "#000000",
};
const FX_DISP: Fx = { id: "disp", label: "Tán sắc", keys: ["dispersion"], init: { dispersion: 1 }, off: { dispersion: 0 }, active: (g) => gnum(g("dispersion")) > 0 };
const FX_DEEP: Fx = { id: "deep", label: "Màu chỗ dày", keys: ["deepColor", "deepSat"], init: { deepSat: 0.3 }, off: { deepSat: 0, deepColor: "" }, active: (g) => gnum(g("deepSat")) > 0 || (typeof g("deepColor") === "string" && g("deepColor") !== "") };
const FX_TURB: Fx = { id: "turb", label: "Độ đục (tán xạ)", keys: ["turbidity", "scatterColor"], init: { turbidity: 0.3 }, off: { turbidity: 0, scatterColor: "" }, active: (g) => gnum(g("turbidity")) > 0 };
const FX_CHORD: Fx = { id: "chord", label: "Độ sâu theo đường đi", keys: ["chord"], init: { chord: 0.3 }, off: { chord: 0 }, active: (g) => gnum(g("chord")) > 0 };
const FX_SURF: Fx = { id: "surf", label: "Lớp mặt bóng", keys: ["surface"], init: { surface: 0.5 }, off: { surface: 0 }, active: (g) => gnum(g("surface")) > 0 };

const FX_TUNE: Record<TuneKind, Fx[]> = {
  plastic: [FX_COAT, FX_SHEEN, FX_TRANS_TUNE],
  glass: [FX_DISP],
  water: [FX_DEEP, FX_TURB, FX_CHORD, FX_SURF],
};
/** Nhôm: vật liệu thường (Cơ bản) với độ kim loại tối đa, nhám vừa, không lớp bóng. */
const ALUMINUM: Record<string, PropVal> = {
  color: "#d3d6d9",
  metalness: 1,
  roughness: 0.3,
  specularIntensity: 1,
  clearcoat: 0,
  clearcoatRoughness: 0,
  sheen: 0,
  transmission: 0,
  opacity: 1,
  double: false,
  emissive: "#000000",
  emissiveIntensity: 1,
};
const PLAIN_PRESETS: { name: string; p: Record<string, PropVal> }[] = [
  { name: "Nhôm (mặc định)", p: ALUMINUM },
  { name: "Nhôm xước (satin)", p: { ...ALUMINUM, roughness: 0.38 } },
  { name: "Nhôm anod mờ", p: { ...ALUMINUM, color: "#c9ccd0", roughness: 0.52 } },
  { name: "Nhôm bóng gương", p: { ...ALUMINUM, color: "#dfe2e5", roughness: 0.08 } },
];

const fxPlain = (physical: boolean): Fx[] => (physical ? [FX_COAT, FX_SHEEN, FX_TRANS_PLAIN, FX_EMIT] : [FX_EMIT]);

/** Gom các nhóm cũ (theo từng loại vật liệu) về vài nhóm chung. */
const UNIFIED_GROUP: Record<string, string> = {
  "Màu và bề mặt": "Màu và bề mặt",
  Màu: "Màu và bề mặt",
  "Màu cơ bản": "Màu và bề mặt",
  "Bề mặt": "Màu và bề mặt",
  "Độ trong": "Độ trong và khúc xạ",
  "Khúc xạ": "Độ trong và khúc xạ",
  "Màu chỗ dày": "Độ trong và khúc xạ",
  "Độ đục và chiều sâu": "Độ trong và khúc xạ",
};

/** Tiêu đề phẳng của một cụm thuộc tính (không thu gọn), có nút gỡ nếu là hiệu ứng. */
function PropSection({ title, onRemove, children }: { title: string; onRemove?: () => void; children: ReactNode }) {
  return (
    <section>
      <div className="mb-1 flex h-5 items-center justify-between border-b border-slate-100 text-[11px] font-semibold text-slate-500">
        <span className="truncate">{title}</span>
        {onRemove && (
          <button type="button" onClick={onRemove} aria-label={`Gỡ ${title}`} title="Gỡ hiệu ứng này" className="grid h-5 w-5 place-items-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-900">
            <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        )}
      </div>
      <div className="space-y-1.5">{children}</div>
    </section>
  );
}

function PropField({ f, values, onSet }: { f: FieldDef; values: Record<string, unknown>; onSet: (k: string, v: PropVal) => void }) {
  if (f.type === "color") {
    const raw = typeof values[f.k] === "string" ? (values[f.k] as string) : "";
    const isAuto = !!f.auto && raw === "";
    const fallback = typeof values.color === "string" ? (values.color as string) : "#ffffff";
    const hex = raw || fallback;
    return (
      <BRow label={f.label}>
        <div className="flex items-center gap-1">
          {f.auto && (
            <button type="button" onClick={() => onSet(f.k, isAuto ? hex : "")} className={`${B_BTN} flex-1`}>
              {isAuto ? "Tự động" : "Về tự động"}
            </button>
          )}
          {!isAuto && (
            <StudioColorSwatch value={hex} onChange={(h) => onSet(f.k, h)} label={f.label} className="block h-6 min-w-0 flex-1 overflow-hidden rounded-[5px] border border-slate-300" />
          )}
        </div>
      </BRow>
    );
  }
  if (f.type === "check") return <BCheck label={f.label} checked={!!values[f.k]} onChange={(v) => onSet(f.k, v)} />;
  const step = f.step ?? 0.01;
  const val = typeof values[f.k] === "number" ? (values[f.k] as number) : (f.min ?? 0);
  return <BSlider label={f.label} value={val} min={f.min ?? 0} max={f.max ?? 1} step={step} display={fmt(val, step)} onChange={(v) => onSet(f.k, v)} />;
}

/**
 * Toàn bộ thuộc tính của một vật liệu trong MỘT danh sách dài: cụm nền (màu và bề mặt, độ trong...)
 * rồi tới các hiệu ứng đã thêm. Hiệu ứng chưa dùng nằm trong ô "Thêm hiệu ứng".
 */
function PropList({ fields, fx, values, onSet, children }: { fields: FieldDef[]; fx: Fx[]; values: Record<string, unknown>; onSet: (k: string, v: PropVal) => void; children?: ReactNode }) {
  const get = (k: string) => values[k];
  const visible = fields.filter((f) => !f.when || f.when(values as TuneParams));
  const fxKeys = new Set(fx.flatMap((e) => e.keys));
  const base = visible.filter((f) => !fxKeys.has(f.k));
  const groups = [...new Set(base.map((f) => UNIFIED_GROUP[f.group] ?? f.group))];
  const active = fx.filter((e) => e.active(get));
  const idle = fx.filter((e) => !e.active(get));
  return (
    <div className="space-y-2.5">
      {idle.length > 0 && (
        <BRow label="Thêm hiệu ứng">
          <select
            aria-label="Thêm hiệu ứng"
            value=""
            onChange={(e) => {
              const x = idle.find((i) => i.id === e.target.value);
              if (x) for (const [k, v] of Object.entries(x.init)) onSet(k, v);
            }}
            className="h-6 w-full rounded-[5px] bg-slate-100 px-2 text-[11.5px] text-slate-800 hover:bg-slate-200"
          >
            <option value="">＋ Chọn…</option>
            {idle.map((i) => (
              <option key={i.id} value={i.id}>
                {i.label}
              </option>
            ))}
          </select>
        </BRow>
      )}
      {groups.map((g) => (
        <PropSection key={g} title={g}>
          {base
            .filter((f) => (UNIFIED_GROUP[f.group] ?? f.group) === g)
            .map((f) => (
              <PropField key={f.k} f={f} values={values} onSet={onSet} />
            ))}
        </PropSection>
      ))}
      {active.map((e) => (
        <PropSection
          key={e.id}
          title={e.label}
          onRemove={() => {
            for (const [k, v] of Object.entries(e.off)) onSet(k, v);
          }}
        >
          {visible
            .filter((f) => e.keys.includes(f.k))
            .map((f) => (
              <PropField key={f.k} f={f} values={values} onSet={onSet} />
            ))}
        </PropSection>
      ))}
      {children}
    </div>
  );
}

/** Lấy màu nước từ ảnh đồ uống thật: chọn ảnh rồi bấm vào thân chai / ly (lấy trung bình vùng 5x5 điểm), hoặc dùng ống hút màu của trình duyệt. */
function ImageColorPicker({ onPick }: { onPick: (hex: string) => void }) {
  const [src, setSrc] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const urlRef = useRef<string | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  useEffect(
    () => () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    },
    [],
  );
  type EyeDropperCtor = new () => { open: () => Promise<{ sRGBHex: string }> };
  const eyeCtor = typeof window !== "undefined" ? (window as unknown as { EyeDropper?: EyeDropperCtor }).EyeDropper : undefined;

  const choose = (f: File | undefined) => {
    if (!f || !f.type.startsWith("image/")) return;
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = URL.createObjectURL(f);
    setSrc(urlRef.current);
    setPicked(null);
  };

  const sample = (e: ReactMouseEvent<HTMLImageElement>) => {
    const img = imgRef.current;
    if (!img || !img.naturalWidth) return;
    const r = img.getBoundingClientRect();
    const x = Math.round(((e.clientX - r.left) / r.width) * img.naturalWidth);
    const y = Math.round(((e.clientY - r.top) / r.height) * img.naturalHeight);
    const cv = document.createElement("canvas");
    cv.width = 5;
    cv.height = 5;
    const ctx = cv.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    ctx.drawImage(img, x - 2, y - 2, 5, 5, 0, 0, 5, 5);
    const d = ctx.getImageData(0, 0, 5, 5).data;
    let rr = 0;
    let gg = 0;
    let bb = 0;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) {
      if ((d[i + 3] ?? 0) < 128) continue;
      rr += d[i] ?? 0;
      gg += d[i + 1] ?? 0;
      bb += d[i + 2] ?? 0;
      n++;
    }
    if (!n) return;
    const hex = "#" + [rr, gg, bb].map((v) => Math.round(v / n).toString(16).padStart(2, "0")).join("");
    setPicked(hex);
    onPick(hex);
  };

  const eye = async () => {
    if (!eyeCtor) return;
    try {
      const res = await new eyeCtor().open();
      setPicked(res.sRGBHex);
      onPick(res.sRGBHex);
    } catch {
      /* người dùng hủy */
    }
  };

  return (
    <div className="space-y-1.5">
      <p className="text-[11px] leading-4 text-slate-400">Chọn ảnh đồ uống thật rồi bấm vào phần thân chai (nơi màu đều, tránh vệt sáng). Nước sẽ ra đúng màu đó.</p>
      <div className="flex gap-1">
        <label className={`${B_BTN} flex-1 cursor-pointer text-center`}>
          Chọn ảnh mẫu
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => choose(e.target.files?.[0])} />
        </label>
        {eyeCtor && (
          <button type="button" onClick={eye} className={`${B_BTN} flex-1`}>
            Ống hút màu
          </button>
        )}
      </div>
      {src && (
        // eslint-disable-next-line @next/next/no-img-element
        <img ref={imgRef} src={src} alt="Ảnh mẫu để lấy màu" onClick={sample} className="w-full cursor-crosshair rounded-[5px] border border-slate-200" />
      )}
      {picked && (
        <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
          <span className="h-4 w-4 rounded-[4px] border border-slate-300" style={{ backgroundColor: picked }} />
          Đã lấy {picked.toUpperCase()}
        </div>
      )}
    </div>
  );
}

function TunePanel({
  info,
  onParam,
  onOver,
  onPreset,
  onReset,
}: {
  info: TuneInfo;
  onParam: (id: number, k: string, v: number | string | boolean) => void;
  onOver: (id: number, k: string, v: number) => void;
  onPreset: (id: number, index: number) => void;
  onReset: (id: number) => void;
}) {
  const presets = TUNE_PRESETS[info.kind];
  const extra = extraOverFields(info.kind);
  return (
    <BPanel title={info.name}>
      <div className="space-y-2.5">
        <BRow label="Mẫu có sẵn">
          <select
            aria-label="Chọn mẫu nhanh"
            value=""
            onChange={(e) => {
              if (e.target.value !== "") onPreset(info.id, Number(e.target.value));
            }}
            className="h-6 w-full rounded-[5px] bg-slate-100 px-2 text-[11.5px] text-slate-800 hover:bg-slate-200"
          >
            <option value="">Chọn…</option>
            {presets.map((pr, i) => (
              <option key={pr.name} value={i}>
                {pr.name}
              </option>
            ))}
          </select>
        </BRow>
        <PropList fields={TUNE_FIELDS[info.kind]} fx={FX_TUNE[info.kind]} values={info.params} onSet={(k, v) => onParam(info.id, k, v)}>
          {info.kind === "water" && (
            <PropSection title="Lấy màu từ ảnh mẫu">
              <ImageColorPicker onPick={(hex) => onParam(info.id, "color", hex)} />
            </PropSection>
          )}
          {extra.length > 0 && (
            <PropSection title="Thuộc tính chung">
              {extra.map((f) => {
                const step = f.step ?? 0.01;
                const val = info.over[f.k] ?? info.live[f.k] ?? f.min ?? 0;
                return <BSlider key={f.k} label={f.label} value={val} min={f.min ?? 0} max={f.max ?? 1} step={step} display={fmt(val, step)} onChange={(v) => onOver(info.id, f.k, v)} />;
              })}
            </PropSection>
          )}
        </PropList>
        <button type="button" onClick={() => onReset(info.id)} className={B_BTN}>
          Đặt lại
        </button>
      </div>
    </BPanel>
  );
}

/* ---------- bảng vật liệu cho nắp, nhãn và mọi vật liệu thường khác ---------- */

function PlainPanel({
  info,
  onParam,
  onReset,
  onAlign,
}: {
  info: PlainInfo;
  onParam: (id: number, k: string, v: number | string | boolean) => void;
  onReset: (id: number) => void;
  onAlign?: () => void;
}) {
  const physical = info.values.physical === true;
  return (
    <BPanel title={info.name}>
      <div className="space-y-2.5">
        {!physical && <p className="text-[11px] leading-4 text-slate-400">Vật liệu cơ bản: chưa có lớp bóng, sheen và xuyên sáng.</p>}
        {onAlign && (
          <button type="button" onClick={onAlign} className={B_BTN}>
            UV editor
          </button>
        )}
        <BRow label="Mẫu có sẵn">
          <select
            aria-label="Chọn mẫu nhanh"
            value=""
            onChange={(e) => {
              const pr = PLAIN_PRESETS[Number(e.target.value)];
              if (e.target.value !== "" && pr) for (const [k, v] of Object.entries(pr.p)) onParam(info.id, k, v);
            }}
            className="h-6 w-full rounded-[5px] bg-slate-100 px-2 text-[11.5px] text-slate-800 hover:bg-slate-200"
          >
            <option value="">Chọn…</option>
            {PLAIN_PRESETS.map((pr, i) => (
              <option key={pr.name} value={i}>
                {pr.name}
              </option>
            ))}
          </select>
        </BRow>
        <PropList fields={PLAIN_FIELDS} fx={fxPlain(physical)} values={info.values} onSet={(k, v) => onParam(info.id, k, v)} />
        <button type="button" onClick={() => onReset(info.id)} className={B_BTN}>
          Đặt lại
        </button>
      </div>
    </BPanel>
  );
}

/**
 * Bảng Vật liệu dùng chung cho mọi thành phần chọn từ Layer.
 * Nước / nhựa / thủy tinh đi qua công thức riêng của chúng (kèm mục Thuộc tính chung),
 * nắp / nhãn và các vật liệu thường khác chỉnh trực tiếp. Nút chọn nhiều vật liệu (vd. Nắp có 2 lớp) thì chọn từng vật liệu ở hàng "Vật liệu".
 */
function MaterialInspector({
  hasSelection,
  matIds,
  matNames,
  activeId,
  onPick,
  tune,
  plain,
  onTuneParam,
  onTuneOver,
  onTuneKind,
  onTunePreset,
  onTuneReset,
  onPlainParam,
  onPlainReset,
  onAlign,
  adminKind,
}: {
  hasSelection: boolean;
  matIds: number[];
  matNames: string[];
  activeId: number | null;
  onPick: (id: number) => void;
  tune: TuneInfo | null;
  plain: PlainInfo | null;
  onTuneParam: (id: number, k: string, v: number | string | boolean) => void;
  onTuneOver: (id: number, k: string, v: number) => void;
  onTuneKind: (id: number, kind: TuneKind) => void;
  onTunePreset: (id: number, index: number) => void;
  onTuneReset: (id: number) => void;
  onPlainParam: (id: number, k: string, v: number | string | boolean) => void;
  onPlainReset: (id: number) => void;
  onAlign?: () => void;
  /** Chỉ admin, khi đang chỉnh một GLB nhập vào: chọn loại vật liệu sẽ ghi vào tệp xuất. */
  adminKind?: { value: MatKind; onChange: (k: MatKind | "aluminum") => void };
}) {
  if (!hasSelection || activeId === null) {
    return <p className="rounded-lg border border-dashed border-slate-300 px-3 py-5 text-center text-[12px] leading-5 text-slate-500">Chọn một thành phần trong Object ở trên để chỉnh vật liệu.</p>;
  }
  // Chọn / đổi vật liệu: admin chọn đủ 4 loại (ghi vào tệp xuất); người dùng thường chỉ đổi nhựa <-> kính nếu được phép.
  const materialPick: { value: string; options: { value: string; label: string }[]; onChange: (v: string) => void } | null = adminKind
    ? {
        value: adminKind.value === "none" && plain && gnum(plain.values.metalness) >= 0.9 ? "aluminum" : adminKind.value,
        options: [
          { value: "none", label: "Cơ bản (nắp, nhãn...)" },
          { value: "aluminum", label: "Nhôm" },
          { value: "plastic", label: "Nhựa" },
          { value: "glass", label: "Kính" },
          { value: "water", label: "Nước" },
        ],
        onChange: (v) => adminKind.onChange(v as MatKind | "aluminum"),
      }
    : tune?.canSwitch
      ? {
          value: tune.kind,
          options: [
            { value: "plastic", label: KIND_LABEL.plastic },
            { value: "glass", label: KIND_LABEL.glass },
          ],
          onChange: (v) => onTuneKind(tune.id, v as TuneKind),
        }
      : null;
  return (
    <>
      {materialPick && (
        <div className="mb-2">
          <BRow label="Vật liệu">
            <select aria-label="Vật liệu" value={materialPick.value} onChange={(e) => materialPick.onChange(e.target.value)} className={B_INPUT}>
              {materialPick.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </BRow>
        </div>
      )}
      {matIds.length > 1 && (
        <div className="mb-2">
          <BSeg label="Vật liệu" value={activeId} options={matIds.map((id) => ({ value: id, label: matNames[id] ?? `#${id + 1}`, title: matNames[id] }))} onChange={onPick} />
        </div>
      )}
      {tune ? (
        <TunePanel key={tune.id} info={tune} onParam={onTuneParam} onOver={onTuneOver} onPreset={onTunePreset} onReset={onTuneReset} />
      ) : plain ? (
        <PlainPanel key={plain.id} info={plain} onParam={onPlainParam} onReset={onPlainReset} onAlign={onAlign} />
      ) : null}
    </>
  );
}

/* ---------- Layer: cây thành phần của chai (kiểu Outliner của Blender) ---------- */

function OutlineIcon({ kind }: { kind: "root" | OutlineNode["kind"] }) {
  const common = { viewBox: "0 0 24 24", className: "h-3.5 w-3.5 shrink-0", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  if (kind === "material")
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="8" />
        <path d="M7.5 9.5c2-2.4 6-2.9 9-1" />
      </svg>
    );
  if (kind === "mesh")
    return (
      <svg {...common}>
        <path d="M12 4 20.5 19h-17Z" />
      </svg>
    );
  if (kind === "root")
    return (
      <svg {...common}>
        <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />
      </svg>
    );
  return (
    <svg {...common}>
      <path d="m12 3 8 4.5v9L12 21l-8-4.5v-9Z" />
      <path d="m4 7.5 8 4.5 8-4.5M12 12v9" />
    </svg>
  );
}

function Outliner({
  title,
  nodes,
  selKey,
  activeMat,
  hidden,
  onSelect,
  onToggle,
  onRename,
}: {
  title: string;
  nodes: OutlineNode[];
  selKey: string | null;
  activeMat: number | null;
  hidden: Set<string>;
  onSelect: (n: OutlineNode) => void;
  onToggle: (n: OutlineNode) => void;
  /** Có thì cho đổi tên: bấm vào tên đang chọn (hoặc nhấp đúp). Chỉ admin đang mở GLB mới có. */
  onRename?: (n: OutlineNode, name: string) => void;
}) {
  const [panelOpen, setPanelOpen] = useState(true);
  const [edit, setEdit] = useState<{ key: string; draft: string } | null>(null);
  const cancelled = useRef(false);
  const startEdit = (n: OutlineNode) => {
    if (!onRename) return;
    cancelled.current = false;
    setEdit({ key: n.key, draft: n.name });
  };
  const commitEdit = (n: OutlineNode) => {
    if (cancelled.current || !edit || edit.key !== n.key) return;
    const v = edit.draft.trim();
    setEdit(null);
    if (v && v !== n.name) onRename?.(n, v);
  };
  const [open, setOpen] = useState<Record<string, boolean>>({});
  // mặc định: gốc mở sẵn (thấy các thành phần), các cấp sâu hơn thu gọn
  const isOpen = (key: string, depth: number) => open[key] ?? depth < 1;
  const toggle = (key: string, depth: number) => setOpen((o) => ({ ...o, [key]: !(o[key] ?? depth < 1) }));
  const chevron = (on: boolean) => (
    <svg viewBox="0 0 24 24" className={`h-3 w-3 transition ${on ? "rotate-90" : ""}`} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m9 6 6 6-6 6" />
    </svg>
  );

  const renderRow = (n: OutlineNode, depth: number, dim: boolean): ReactNode => {
    const kids = n.children.length > 0;
    const expanded = kids && isOpen(n.key, depth);
    const on = selKey === n.key;
    const off = hidden.has(n.key);
    const faded = dim || off;
    const act = !on && n.kind === "material" && n.matIds[0] === activeMat;
    return (
      <li key={n.key}>
        <div
          className={`flex h-6 items-center rounded-[5px] pr-0.5 text-[12px] transition ${on ? "bg-black text-white" : act ? "bg-slate-200 text-slate-950" : "text-slate-800 hover:bg-slate-100"}`}
          style={{ paddingLeft: depth * 12 }}
        >
          {kids ? (
            <button type="button" aria-label={expanded ? "Thu gọn" : "Mở rộng"} aria-expanded={expanded} onClick={() => toggle(n.key, depth)} className="grid h-6 w-5 shrink-0 place-items-center opacity-70 hover:opacity-100">
              {chevron(expanded)}
            </button>
          ) : (
            <span className="w-5 shrink-0" aria-hidden="true" />
          )}
          {edit?.key === n.key ? (
            <div className="flex h-6 min-w-0 flex-1 items-center gap-1.5">
              <OutlineIcon kind={n.kind} />
              <input
                aria-label="Tên mới"
                value={edit.draft}
                maxLength={60}
                ref={(el) => {
                  if (el && el.dataset.f !== "1") {
                    el.dataset.f = "1";
                    el.focus();
                    el.select();
                  }
                }}
                onChange={(e) => setEdit({ key: n.key, draft: e.target.value })}
                onBlur={() => commitEdit(n)}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === "Enter") commitEdit(n);
                  else if (e.key === "Escape") {
                    cancelled.current = true;
                    setEdit(null);
                  }
                }}
                className="h-5 min-w-0 flex-1 rounded border border-sky-500 bg-white px-1 text-[12px] text-slate-950 outline-none"
              />
            </div>
          ) : (
            <button
              type="button"
              aria-pressed={on}
              title={onRename ? `${n.name} (bấm lần nữa hoặc nhấp đúp để đổi tên)` : n.name}
              onClick={() => (on && onRename ? startEdit(n) : onSelect(n))}
              onDoubleClick={() => startEdit(n)}
              className={`flex h-6 min-w-0 flex-1 items-center gap-1.5 text-left focus-visible:outline focus-visible:outline-1 focus-visible:outline-slate-900/60 ${faded ? "opacity-45" : ""}`}
            >
              <OutlineIcon kind={n.kind} />
              <span className="min-w-0 truncate">{n.kind === "material" ? n.name : prettyName(n.name)}</span>
            </button>
          )}
          {n.obj && (
            <button type="button" aria-label={off ? "Hiện thành phần" : "Ẩn thành phần"} aria-pressed={!off} title={off ? "Hiện" : "Ẩn"} onClick={() => onToggle(n)} className="grid h-6 w-6 shrink-0 place-items-center opacity-70 hover:opacity-100">
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {off ? (
                  <>
                    <path d="M3 3l18 18" />
                    <path d="M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.2M6.6 6.6C3.8 8.4 2 12 2 12s3.5 7 10 7c1.6 0 3-.4 4.3-1" />
                  </>
                ) : (
                  <>
                    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
                    <circle cx="12" cy="12" r="3" />
                  </>
                )}
              </svg>
            </button>
          )}
        </div>
        {expanded && <ul>{n.children.map((c) => renderRow(c, depth + 1, faded))}</ul>}
      </li>
    );
  };

  if (nodes.length === 0) return null;
  const rootOpen = open.__root ?? true;
  return (
    <div className="shrink-0 border-b border-slate-200 bg-white">
      <button
        type="button"
        aria-expanded={panelOpen}
        onClick={() => setPanelOpen((o) => !o)}
        className="flex h-8 w-full items-center gap-1.5 px-2.5 text-[12px] font-semibold text-slate-900 hover:bg-slate-50 focus-visible:outline focus-visible:outline-1 focus-visible:outline-slate-900/60"
      >
        <span className="text-slate-400">{chevron(panelOpen)}</span>
        Object
      </button>
      {panelOpen && (
        <ul aria-label="Object" className="max-h-28 overflow-y-auto px-2 pb-2 lg:max-h-60 [scrollbar-color:#cbd5e1_transparent] [scrollbar-width:thin]">
          <li>
            <button
              type="button"
              aria-expanded={rootOpen}
              onClick={() => setOpen((o) => ({ ...o, __root: !(o.__root ?? true) }))}
              className="flex h-6 w-full items-center rounded-[5px] pr-1 text-left text-[12px] font-medium text-slate-900 hover:bg-slate-100 focus-visible:outline focus-visible:outline-1 focus-visible:outline-slate-900/60"
            >
              <span className="grid h-6 w-5 shrink-0 place-items-center opacity-70">{chevron(rootOpen)}</span>
              <span className="flex min-w-0 items-center gap-1.5">
                <OutlineIcon kind="root" />
                <span className="truncate">{title}</span>
              </span>
            </button>
            {rootOpen && <ul>{nodes.map((n) => renderRow(n, 1, false))}</ul>}
          </li>
        </ul>
      )}
    </div>
  );
}

/* ---------- thành phần chính ---------- */

type Phase = "loading" | "ready" | "error";
type TabId = "model" | "library" | "color" | "label" | "bg" | "light" | "material" | "export";

const DEFAULT_WATER: WaterParams = { tint: 0.35, turbidity: 0 };

function waterParamsFrom(cfg: Record<string, unknown>): WaterParams {
  const mats = Array.isArray(cfg.materials) ? (cfg.materials as { kind?: string; params?: Record<string, unknown> }[]) : [];
  const p = mats.find((m) => m.kind === "water")?.params;
  const n = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);
  return p ? { tint: n(p.tint, DEFAULT_WATER.tint), turbidity: n(p.turbidity, DEFAULT_WATER.turbidity) } : DEFAULT_WATER;
}

export function Studio3DUtility() {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<Viewer | null>(null);
  const storeRef = useRef<PartStore | null>(null);
  const bgColorRef = useRef<Col | null>(null);
  const poseRef = useRef<ReturnType<typeof readPose> | null>(null);
  const stopFlyRef = useRef<(() => void) | null>(null);
  const tokenRef = useRef(0);
  const waterParamsRef = useRef<WaterParams>(DEFAULT_WATER);
  const tunesRef = useRef<TuneEntry[]>([]);
  const customHdriRef = useRef<{ url: string; type: "exr" | "hdr"; name: string } | null>(null);
  const lastModelIdRef = useRef<string | null>(null);
  const capKeepRef = useRef<string | null>(null); // màu nắp người dùng đã chọn (giữ khi nạp lại)
  const waterKeepRef = useRef<{ touched: boolean; density: number }>({ touched: false, density: 0.5 });
  const capBaseRef = useRef<CapFinish | null>(null); // thông số nắp nguyên bản của chai (để "Đặt lại")
  const capFinishKeepRef = useRef<CapFinish | null>(null); // thông số nắp người dùng đã chọn (giữ khi nạp lại)
  const lightRef = useRef<LightState | null>(null); // null = người dùng chưa đổi
  const lightBaseRef = useRef<LightState>({ gain: 1, rotate: 0, tone: "Neutral" });
  const labelIdsRef = useRef<number[]>([]);
  const capIdsRef = useRef<number[]>([]);
  const labelCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const dialogInput = useRef<HTMLInputElement>(null);
  const labelMeshesRef = useRef<ReturnType<typeof labelMeshes> | null>(null);
  const hoverRef = useRef(false);
  const openDialogRef = useRef<() => void>(() => {});
  const adminRef = useRef<AdminSession | null>(null); // phiên nhập GLB (admin)
  const adminModelRef = useRef<StudioModel | null>(null);
  const adminUrlsRef = useRef<string[]>([]);
  const adminPlainRef = useRef<Map<number, Record<string, PropVal>>>(new Map()); // giá trị vật liệu thường áp sau khi nạp lại (vd. chọn Nhôm cho vật liệu đang là Nhựa)
  const adminFreshRef = useRef<Set<number>>(new Set()); // vật liệu vừa đổi loại: đặt thông số mặc định sau khi nạp
  const adminSeqRef = useRef(0);
  const adminFileInput = useRef<HTMLInputElement>(null);
  const activeMatRef = useRef<number | null>(null); // vật liệu đang chỉnh ở bảng Vật liệu (đọc được trong hàm async)
  const plainKeepRef = useRef<Map<number, PlainValues>>(new Map()); // chỉnh tay vật liệu thường, giữ khi nạp lại cùng mẫu

  // Gian hàng 3D: chế độ riêng, đã mở thì giữ nguyên để quay lại không mất nhãn đã dán
  const [booth, setBooth] = useState<{ open: boolean; id: string | null } | null>(null);
  const boothOpen = booth?.open ?? false;
  const boothOpenRef = useRef(false);
  useEffect(() => {
    boothOpenRef.current = boothOpen;
    const r = viewerRef.current?.renderer;
    if (!boothOpen || !r) return;
    const draw = r.render;
    r.render = () => {}; // tạm ngừng vẽ khung chai khi đang ở gian hàng
    return () => {
      r.render = draw;
    };
  }, [boothOpen]);

  const [modelId, setModelId] = useState<string>(STUDIO_MODELS[0]?.id ?? "");
  const [phase, setPhase] = useState<Phase>("loading");
  const [progress, setProgress] = useState(0); // phần trăm đã tải (0..100), chỉ dùng khi phase = "loading"
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [hdriName, setHdriName] = useState<string | null>(null);
  const [tunes, setTunes] = useState<TuneInfo[]>([]);
  const [light, setLight] = useState<LightState>({ gain: 1, rotate: 0, tone: "Neutral" });
  const [hasWater, setHasWater] = useState(false);
  const [hasCap, setHasCap] = useState(false);
  const [hasLabel, setHasLabel] = useState(false);
  const [waterHex, setWaterHex] = useState("#bfe6ff");
  const [waterDensity, setWaterDensity] = useState(0.5);
  const [waterTouched, setWaterTouched] = useState(false);
  const [capHex, setCapHex] = useState("#111827");
  const [capTouched, setCapTouched] = useState(false);
  const [capFinish, setCapFinish] = useState<CapFinish>(DEFAULT_CAP_FINISH);

  // Thư viện vật liệu (Admin chỉnh sẵn, mọi người chọn nhanh)
  const { user } = useAuth();
  const [presets, setPresets] = useState<StudioPreset[]>([]);
  const [presetStatus, setPresetStatus] = useState<"loading" | "ready" | "error">("loading");
  const [studioAdmin, setStudioAdmin] = useState(false);
  const [presetCat, setPresetCat] = useState<PresetCategory>("water");
  const [activePreset, setActivePreset] = useState<Partial<Record<PresetCategory, string>>>({});
  /** Người dùng tự chỉnh tay thì mẫu đã chọn không còn đúng nữa → bỏ dấu "đang chọn" ở các nhóm liên quan. */
  const clearActive = (...cats: PresetCategory[]) =>
    setActivePreset((a) => {
      if (!cats.some((c) => a[c])) return a;
      const next = { ...a };
      for (const c of cats) delete next[c];
      return next;
    });

  const [labelOn, setLabelOn] = useState(false);
  const [adjust, setAdjust] = useState<ImageAdjust>(DEFAULT_ADJUST);
  const [imageBusy, setImageBusy] = useState(false);
  const [imageDrag, setImageDrag] = useState(false);
  const [hoverLabel, setHoverLabel] = useState(false);
  const [labelDialog, setLabelDialog] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false); // hỏi xác nhận trước khi "Đặt lại tất cả"
  const [dialogAspect, setDialogAspect] = useState(1.5);
  const dialogAspectRef = useRef(1.5);
  /** Vùng UV thật của mesh nhãn trên toàn tấm texture (% ảnh). Khung UV editor = vùng này. */
  const uvRegionRef = useRef<LabelRect>({ x: 0, y: 0, w: 100, h: 100 });
  useEffect(() => {
    dialogAspectRef.current = dialogAspect;
  }, [dialogAspect]);
  const [dialogDrag, setDialogDrag] = useState(false);
  const [pending, setPending] = useState<{ canvas: HTMLCanvasElement; url: string; name: string } | null>(null);
  const [placement, setPlacement] = useState<LabelRect>({ x: 0, y: 0, w: 100, h: 100 });
  const [frameBg, setFrameBg] = useState("#ffffff");
  const [uvShow, setUvShow] = useState(true); // bật / tắt khung UV khi căn nhãn
  const uvFileInput = useRef<HTMLInputElement>(null);
  const adminUvUrlRef = useRef<string | null>(null);
  // Phiên nhãn đang dùng trên chai: giữ ảnh gốc + vị trí để mở lại căn chỉnh tiếp.
  const labelSession = useRef<{ canvas: HTMLCanvasElement; url: string; name: string; placement: LabelRect; bg: string } | null>(null);

  const [bgHex, setBgHex] = useState(BG_COLORS[0] ?? "#ffffff");
  const [bgTransparent, setBgTransparent] = useState(false);
  const [exposure, setExposure] = useState(1);
  const [autoRotate, setAutoRotate] = useState(false);
  const [lite, setLite] = useState(false);
  const [tab, setTab] = useState<TabId>("model");
  const [showGrid, setShowGrid] = useState(true);
  const [showAxes, setShowAxes] = useState(true);
  const showGridRef = useRef(true);

  // Layer (cây thành phần kiểu Blender) và vật liệu đang chỉnh
  const [outline, setOutline] = useState<OutlineNode[]>([]);
  const [hidden, setHidden] = useState<Set<string>>(() => new Set());
  const [selKey, setSelKey] = useState<string | null>(null);
  const [selMatIds, setSelMatIds] = useState<number[]>([]);
  const [activeMat, setActiveMat] = useState<number | null>(null);
  const [matNames, setMatNames] = useState<string[]>([]);
  const [labelMatIds, setLabelMatIds] = useState<number[]>([]);
  const [capMatIds, setCapMatIds] = useState<number[]>([]);
  const [plainInfo, setPlainInfo] = useState<PlainInfo | null>(null);

  // nhập GLB mới (chỉ admin)
  const [adminModel, setAdminModel] = useState<StudioModel | null>(null);
  const [adminInfo, setAdminInfo] = useState<AdminSession | null>(null);
  const [adminBusy, setAdminBusy] = useState(false);
  const frameScale = 0.8; // cạnh khung vuông / cạnh ngắn của khung nhìn
  const [stageSize, setStageSize] = useState({ w: 0, h: 0 });

  const [exportSize, setExportSize] = useState<number>(2048);
  const [snap, setSnap] = useState<{ url: string } | null>(null);
  const [exportSamples, setExportSamples] = useState<number>(8);
  const [exportTransparent, setExportTransparent] = useState(true); // mặc định ảnh xem trước / xuất có nền trong suốt
  const [exporting, setExporting] = useState<"save" | "copy" | null>(null);
  const [sizeLimit, setSizeLimit] = useState(Infinity);

  // Giá trị mới nhất cho các hàm async (tránh đóng băng state cũ).
  const settings = useRef({ bgHex, bgTransparent, exposure, autoRotate, adjust, lite });
  useEffect(() => {
    settings.current = { bgHex, bgTransparent, exposure, autoRotate, adjust, lite };
  }, [bgHex, bgTransparent, exposure, autoRotate, adjust, lite]);

  // Toàn màn hình: khóa thanh cuộn của trang trong lúc mở 3D Studio.
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const prev = { h: html.style.overflow, b: body.style.overflow };
    html.style.overflow = "hidden";
    body.style.overflow = "hidden";
    return () => {
      html.style.overflow = prev.h;
      body.style.overflow = prev.b;
    };
  }, []);

  // Theo dõi kích thước khung nhìn để vẽ khung vuông ở giữa.
  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const update = () => setStageSize({ w: el.clientWidth, h: el.clientHeight });
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const frameSide = Math.max(0, Math.round(Math.min(stageSize.w, stageSize.h) * frameScale));

  const canCopy = typeof ClipboardItem !== "undefined" && !!navigator.clipboard?.write;
  const say = useCallback((msg: string) => setNotice(msg), []);

  /** Đọc lại thông số vật liệu thường đang chỉnh (nước / nhựa / thủy tinh thì lấy từ danh sách tunes). */
  const refreshPlain = useCallback((id: number | null) => {
    const store = storeRef.current;
    const m = id !== null && store ? store.mats[id] : undefined;
    if (id === null || !m || tunesRef.current.some((t) => t.id === id)) {
      setPlainInfo(null);
      return;
    }
    setPlainInfo({ id, name: (m.name ?? "").trim() || "Vật liệu", values: readPlain(m) });
  }, []);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 5000);
    return () => window.clearTimeout(t);
  }, [notice]);

  const teardown = useCallback(() => {
    stopFlyRef.current?.();
    const v = viewerRef.current;
    if (v) disposeModel(v, storeRef.current);
    viewerRef.current = null;
    storeRef.current = null;
    tunesRef.current = [];
    bgColorRef.current = null;
    poseRef.current = null;
  }, []);

  const applyBackground = useCallback((hex: string, transparent: boolean) => {
    const v = viewerRef.current;
    const col = bgColorRef.current;
    if (!v || !col) return;
    if (transparent) {
      v.scene.background = null;
      v.renderer.setClearColor(0, 0);
    } else {
      col.set(hex);
      v.scene.background = col;
      v.renderer.setClearColor(col, 1);
    }
    // sàn lưới: cùng màu nền, nét lưới đậm hoặc nhạt theo độ sáng nền; ẩn khi nền trong suốt
    const g = v.grid;
    if (g) {
      if (!transparent && /^#[0-9a-fA-F]{6}$/.test(hex)) {
        const lum = (parseInt(hex.slice(1, 3), 16) * 0.299 + parseInt(hex.slice(3, 5), 16) * 0.587 + parseInt(hex.slice(5, 7), 16) * 0.114) / 255;
        g.material.uniforms.uBg?.value.set(hex);
        g.material.uniforms.uInk?.value.set(lum > 0.5 ? "#000000" : "#ffffff");
      }
      g.visible = showGridRef.current && !transparent;
    }
  }, []);

  // mẫu mới đã vẽ xong: gỡ ngay ảnh chụp của mẫu cũ (không hiệu ứng)
  const snapUrl = snap?.url;
  useEffect(() => {
    if (!snapUrl || phase === "loading") return;
    let raf = requestAnimationFrame(() => {
      raf = requestAnimationFrame(() => setSnap(null));
    });
    return () => cancelAnimationFrame(raf);
  }, [phase, snapUrl]);

  /* ----- nạp một loại chai trong danh mục ----- */

  const loadModel = useCallback(
    async (model: StudioModel, opts?: { keepSelection?: boolean }) => {
      const token = ++tokenRef.current;
      setModelId(model.id);
      setError(null);
      // nạp lại cùng một mẫu (ví dụ đổi HDRI): giữ các chỉnh vật liệu, màu nước, màu nắp đã làm
      const same = lastModelIdRef.current === model.id;
      const keepTunes = same
        ? tunesRef.current.map((e) => ({ id: e.id, baseKind: e.baseKind, kind: e.kind, params: { ...e.params }, df: e.densityFactor, over: { ...e.over } }))
        : [];
      const keepCap = same ? capKeepRef.current : null;
      const keepWater = same ? { ...waterKeepRef.current } : { touched: false, density: 0.5 };
      if (!same) {
        capKeepRef.current = null;
        capFinishKeepRef.current = null;
        waterKeepRef.current = { touched: false, density: 0.5 };
        setActivePreset({});
      }
      // chụp lại khung đang hiển thị để che lúc đổi mẫu, tránh chớp trắng
      const cur = viewerRef.current;
      if (cur) {
        try {
          cur.renderer.render(cur.scene, cur.camera);
          const url = cur.renderer.domElement.toDataURL("image/png");
          const img = new Image();
          img.src = url;
          await img.decode();
          if (token !== tokenRef.current) return;
          setSnap({ url });
          setProgress(0);
          setPhase("loading");
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
          if (token !== tokenRef.current) return;
        } catch {
          /* không chụp được thì đổi mẫu như bình thường */
        }
      }
      setProgress(0);
      setPhase("loading");
      teardown();
      try {
        if (!webglAvailable()) {
          throw new Error("no_webgl");
        }
        const hdri = customHdriRef.current ?? model.hdri ?? DEFAULT_HDRI;
        // Tải song song: bộ viewer, config, model và HDRI cùng lúc (trước đây nối đuôi nhau). Lỗi tải sẵn thì đưa URL gốc
        // cho viewer tự thử và báo lỗi như cũ.
        // Phần trăm tính theo dung lượng (MB xấp xỉ) của từng tệp; tải tệp chiếm 0..90%, dựng mô hình là phần còn lại.
        const weights = { viewer: 0.7, model: 1, hdri: 1.8 };
        const done = { viewer: 0, model: 0, hdri: hdri ? 0 : 1 };
        const track = (key: keyof typeof done) => (fraction: number) => {
          done[key] = fraction;
          if (token !== tokenRef.current) return;
          const sum = done.viewer * weights.viewer + done.model * weights.model + done.hdri * weights.hdri;
          const percent = Math.floor((sum / (weights.viewer + weights.model + weights.hdri)) * 90);
          setProgress((p) => Math.max(p, percent)); // không để con số chạy lùi
        };
        const [mount, cfg, glbUrl, hdriUrl] = await Promise.all([
          loadViewer().then((m) => {
            track("viewer")(1);
            return m;
          }),
          fetchConfigOnce(model.config).catch((): Record<string, unknown> => ({})), // thiếu config.json: dùng mặc định
          fetchAsBlobUrl(model.glb, track("model")).catch(() => model.glb),
          hdri ? fetchAsBlobUrl(hdri.url, track("hdri")).catch(() => hdri.url) : Promise.resolve(undefined),
        ]);
        const host = hostRef.current;
        if (!host || token !== tokenRef.current) return;

        // Tải xong: dựng mô hình làm trình duyệt bận, nên cho con số 90% hiện lên trước rồi mới bắt đầu.
        setProgress(90);
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        if (token !== tokenRef.current) return;

        waterParamsRef.current = waterParamsFrom(cfg);
        const sceneCfg = (cfg.scene ?? {}) as Record<string, unknown>;
        // viewer.js tự quay về ánh sáng studio khi không đọc được HDRI (chỉ ghi console.warn),
        // nên bắt lại cảnh báo đó để báo cho người dùng thay vì im lặng.
        const hdriFlag = { failed: false };
        const origWarn = console.warn;
        if (hdri) {
          console.warn = (...args: unknown[]) => {
            if (typeof args[0] === "string" && args[0].startsWith("HDRI")) hdriFlag.failed = true;
            origWarn.apply(console, args);
          };
        }
        let v: Viewer;
        try {
          v = await mount(host, {
            glb: glbUrl,
            hdri: hdriUrl,
            hdriType: hdri?.type,
            config: {
              ...cfg,
              scene: {
                ...sceneCfg,
                env: hdri ? "hdri" : "product",
                tone: sceneCfg.tone ?? "Neutral",
                bgMode: "color",
                bg: BG_COLORS[0] ?? "#ffffff",
                hdriBg: false,
                autoRotate: false,
                exposure: 1,
              },
            },
          });
        } finally {
          console.warn = origWarn;
        }
        if (token !== tokenRef.current) {
          disposeModel(v, null);
          return;
        }
        if (hdriFlag.failed && customHdriRef.current) {
          URL.revokeObjectURL(customHdriRef.current.url);
          customHdriRef.current = null;
          setHdriName(null);
          say("Không đọc được file HDRI này nên đang dùng ánh sáng mặc định. Hãy thử file .hdr hoặc .exr bản 2K.");
        }
        viewerRef.current = v;
        // Sàn lưới chỉ vẽ mặt trên (FrontSide): xoay xuống dưới đáy chai vẫn thấy chai, không bị sàn đục che.
        if (v.grid) v.grid.material.side = 0;
        bgColorRef.current = v.scene.background;
        fitToFrame(v, host, Math.min(host.clientWidth, host.clientHeight) * frameScale);
        poseRef.current = readPose(v);
        setSizeLimit(maxRenderSize(v));

        const { store } = collectParts(v.root);
        storeRef.current = store;
        labelMeshesRef.current = null;
        hoverRef.current = false;
        setHoverLabel(false);
        tunesRef.current = buildTunes(v, store, cfg);
        for (const k of keepTunes) {
          const e = tunesRef.current.find((t) => t.id === k.id && t.baseKind === k.baseKind);
          if (!e) continue;
          e.kind = k.kind;
          e.params = k.params;
          e.densityFactor = k.df;
          e.over = k.over;
          applyTune(e);
        }
        // admin vừa đổi loại vật liệu: đặt thông số mặc định của loại mới (công thức Material Studio)
        const fresh = adminFreshRef.current;
        if (fresh.size) {
          adminFreshRef.current = new Set();
          for (const e of tunesRef.current) {
            const ix = e.mat.userData.rvIndex;
            if (typeof ix === "number" && fresh.has(ix)) applyTune(e);
          }
        }
        const pending = adminPlainRef.current;
        if (pending.size) {
          adminPlainRef.current = new Map();
          for (const [id, vals] of pending) {
            const pm = store.mats[id];
            if (!pm) continue;
            for (const [k, v] of Object.entries(vals)) setPlain(pm, k, v);
          }
        }
        setTunes(tunesRef.current.map(tuneInfo));
        // thông số gốc của vật liệu thường (nắp, nhãn...) để nút "Đặt lại" khôi phục đúng
        for (const m of store.mats) if (!tunesRef.current.some((t) => t.mat === m)) snapshotPlain(m);
        const waterMat = store.mats.find((m) => m.userData?.rvKind === "water");
        labelIdsRef.current = findPartIds(store, model.labelMesh, /label|nhan|sleeve/);
        capIdsRef.current = findPartIds(store, model.capMesh, /(^|[^a-z])(cap|nap|lid)([^a-z]|$)/);

        setHasWater(!!waterMat);
        setHasCap(capIdsRef.current.length > 0);
        setHasLabel(labelIdsRef.current.length > 0);
        setWaterHex(waterMat?.attenuationColor ? `#${waterMat.attenuationColor.getHexString()}` : "#bfe6ff");
        setWaterDensity(0.5);
        setWaterTouched(false);
        const capMat = store.mats[capIdsRef.current[0] ?? -1];
        setCapHex(capMat?.color ? `#${capMat.color.getHexString()}` : "#111827");
        setCapTouched(false);
        capBaseRef.current = capMat ? readCapFinish(capMat) : null;
        setCapFinish(capBaseRef.current ?? DEFAULT_CAP_FINISH);
        if (keepWater.touched) {
          setWaterDensity(keepWater.density);
          setWaterTouched(true);
        }
        if (keepCap) {
          for (const id of capIdsRef.current) setPartColor(store, id, keepCap);
          setCapHex(keepCap);
          setCapTouched(true);
        }
        const keepFinish = same ? capFinishKeepRef.current : null;
        if (keepFinish) {
          applyCapFinish(store.mats, capIdsRef.current, keepFinish);
          setCapFinish(keepFinish);
          setCapHex(keepFinish.color);
          setCapTouched(true);
        }
        lastModelIdRef.current = model.id;

        // cây Layer + vật liệu đang chọn (cùng mẫu thì giữ lựa chọn và các chỉnh tay)
        if (same) {
          for (const [id, vals] of plainKeepRef.current) {
            const pm = store.mats[id];
            if (pm) applyPlainValues(pm, vals);
          }
        } else {
          plainKeepRef.current = new Map();
        }
        if (!same && !opts?.keepSelection) {
          activeMatRef.current = null;
          setSelKey(null);
          setSelMatIds([]);
          setActiveMat(null);
        }
        setOutline(buildOutline(v.root, store));
        setHidden(new Set());
        setMatNames(store.mats.map((m) => (m.name ?? "").trim() || "Vật liệu"));
        setLabelMatIds([...labelIdsRef.current]);
        setCapMatIds([...capIdsRef.current]);
        refreshPlain(activeMatRef.current);

        // giữ nguyên nền / độ sáng / tự xoay đã chọn, và nhãn người dùng đã tải
        const s = settings.current;
        applyBackground(s.bgHex, s.bgTransparent);
        v.renderer.toneMappingExposure = s.exposure;
        v.controls.autoRotate = s.autoRotate;
        if (s.lite) v.setQuality?.("light");
        lightBaseRef.current = {
          gain: typeof sceneCfg.envGain === "number" ? sceneCfg.envGain : 1,
          rotate: 0,
          tone: (sceneCfg.tone === "ACES" || sceneCfg.tone === "AgX" ? sceneCfg.tone : "Neutral") as ToneName,
        };
        setLight(lightRef.current ?? lightBaseRef.current);
        if (lightRef.current) applyLight(v, lightRef.current);
        const canvas = labelCanvasRef.current;
        if (canvas && labelIdsRef.current.length) {
          for (const id of labelIdsRef.current) {
            replaceImage(v, store, id, canvas);
            adjustImage(store, id, s.adjust);
          }
          setLabelOn(true);
        } else {
          setLabelOn(false);
        }
        setPhase("ready");
      } catch (e) {
        if (token !== tokenRef.current) return;
        console.error(e);
        teardown();
        setError(
          e instanceof Error && e.message === "no_webgl"
            ? "Trình duyệt hoặc thiết bị này không hỗ trợ hiển thị 3D. Hãy thử Chrome, Edge hoặc Safari bản mới."
            : friendlyLoadError(e),
        );
        setPhase("error");
      }
    },
    [applyBackground, refreshPlain, teardown],
  );

  useEffect(() => {
    const first = STUDIO_MODELS[0];
    // máy yếu / màn cảm ứng: mở sẵn chế độ nhẹ (bấm nút "nhẹ" trên thanh công cụ để tắt)
    if (isWeakDevice()) {
      setLite(true);
      settings.current.lite = true;
    }
    const t = window.setTimeout(() => {
      if (first) void loadModel(first);
      else {
        setError("Chưa có mẫu chai nào trong danh mục.");
        setPhase("error");
      }
    }, 0);
    return () => {
      window.clearTimeout(t);
      // eslint-disable-next-line react-hooks/exhaustive-deps -- cố ý: tăng bộ đếm để hủy lần nạp đang chạy
      tokenRef.current++;
      teardown();
    };
  }, [loadModel, teardown]);

  /* ----- chỉ chuột vào nhãn: sáng xanh, bấm để thay ----- */

  useEffect(() => {
    if (phase !== "ready" || !hasLabel) return;
    const host = hostRef.current;
    if (!host) return;
    let raf = 0;
    let last: { x: number; y: number } | null = null;
    let down: { x: number; y: number } | null = null;

    const hit = (x: number, y: number) => {
      const v = viewerRef.current;
      const store = storeRef.current;
      if (!v || !store || !labelIdsRef.current.length) return false;
      labelMeshesRef.current ??= labelMeshes(v.root, store, labelIdsRef.current);
      return pointerHitsMeshes(v, host, labelMeshesRef.current, x, y);
    };
    const setHover = (on: boolean) => {
      const store = storeRef.current;
      if (!store || hoverRef.current === on) return;
      hoverRef.current = on;
      const canvas = viewerRef.current?.renderer.domElement;
      if (canvas) canvas.style.cursor = on ? "pointer" : "";
      setHoverLabel(on);
    };
    const onMove = (e: PointerEvent) => {
      last = { x: e.clientX, y: e.clientY };
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        if (last) setHover(hit(last.x, last.y));
      });
    };
    const onLeave = () => {
      last = null;
      setHover(false);
    };
    const onDown = (e: PointerEvent) => {
      down = { x: e.clientX, y: e.clientY };
    };
    const onUp = (e: PointerEvent) => {
      const d = down;
      down = null;
      if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) return; // kéo xoay thì không tính là bấm
      if (hit(e.clientX, e.clientY)) openDialogRef.current();
    };

    host.addEventListener("pointermove", onMove);
    host.addEventListener("pointerleave", onLeave);
    host.addEventListener("pointerdown", onDown);
    host.addEventListener("pointerup", onUp);
    return () => {
      cancelAnimationFrame(raf);
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerleave", onLeave);
      host.removeEventListener("pointerdown", onDown);
      host.removeEventListener("pointerup", onUp);
      setHover(false);
    };
  }, [phase, hasLabel]);

  /* ----- màu nước ----- */

  /* ----- chỉnh sâu vật liệu ----- */

  const withTune = (id: number, fn: (e: TuneEntry) => void) => {
    const e = tunesRef.current.find((t) => t.id === id);
    if (!e) return;
    fn(e);
    clearActive(...(e.baseKind === "water" ? (["water"] as const) : (["plastic", "glass"] as const)));
    setTunes(tunesRef.current.map(tuneInfo));
  };

  const changeTuneParam = (id: number, k: string, value: number | string | boolean) =>
    withTune(id, (e) => {
      setTuneParam(e, k, value);
      if (e.kind === "water" && k === "color" && typeof value === "string") {
        setWaterHex(value);
        setWaterTouched(true);
      }
    });

  const changeTuneKind = (id: number, kind: TuneKind) => withTune(id, (e) => setTuneKind(e, kind));

  const changeTunePreset = (id: number, index: number) =>
    withTune(id, (e) => {
      applyTunePreset(e, index);
      if (e.kind === "water" && typeof e.params.color === "string") {
        setWaterHex(e.params.color);
        setWaterTouched(true);
      }
    });

  const resetTuneOne = (id: number) =>
    withTune(id, (e) => {
      resetTune(e);
      if (e.kind === "water") {
        setWaterDensity(0.5);
        setWaterTouched(false);
        waterKeepRef.current = { touched: false, density: 0.5 };
        setWaterHex(`#${e.mat.attenuationColor.getHexString()}`);
      }
    });

  const changeTuneOver = (id: number, k: string, value: number) => withTune(id, (e) => setTuneOver(e, k, value));

  /* ----- Layer: bấm một thành phần thì nhảy sang tab Vật liệu và chỉnh vật liệu của nó ----- */

  const chooseMat = (id: number | null) => {
    activeMatRef.current = id;
    setActiveMat(id);
    refreshPlain(id);
  };

  useLayoutEffect(() => {
    const first = outline[0];
    if (phase !== "ready" || !first || selKey !== null) return;
    const id = first.matIds[0] ?? null;
    activeMatRef.current = id;
    setSelKey(first.key);
    setSelMatIds(first.matIds);
    setActiveMat(id);
    refreshPlain(id);
  }, [phase, outline, selKey, refreshPlain]);

  const selectNode = (node: OutlineNode) => {
    setSelKey(node.key);
    setSelMatIds(node.matIds);
    setTab("material");
    const cur = activeMatRef.current;
    chooseMat(cur !== null && node.matIds.includes(cur) ? cur : (node.matIds[0] ?? null));
  };

  /** Đổi tên vật thể (admin): đổi ngay trong khung 3D và ghi vào tệp GLB đang chỉnh nên xuất gói là có tên mới. */
  const renameNode = (node: OutlineNode, raw: string) => {
    const a = adminRef.current;
    const v = viewerRef.current;
    const store = storeRef.current;
    if (!a || !v || !store || adminModelRef.current?.id !== modelId) return;
    const name = sanitizeNodeName(raw).trim().slice(0, 60);
    if (!name || name === node.name) return;
    if (node.kind === "material") {
      const m = store.mats[node.matIds[0] ?? -1];
      if (!m) return;
      m.name = name;
      const ix = m.userData.rvIndex;
      const mats = a.json.materials as { name?: string }[] | undefined;
      if (typeof ix === "number" && mats?.[ix]) mats[ix].name = name;
    } else {
      const old = node.name;
      v.root.traverse((o) => {
        if (o.name === old) o.name = name;
      });
      for (const list of [a.json.nodes, a.json.meshes] as ({ name?: string }[] | undefined)[]) {
        for (const e of list ?? []) if (typeof e.name === "string" && sanitizeNodeName(e.name) === old) e.name = name;
      }
      if (a.labelMesh === old) a.labelMesh = name;
      if (a.capMesh === old) a.capMesh = name;
    }
    setOutline(buildOutline(v.root, store));
    setMatNames(store.mats.map((m) => (m.name ?? "").trim() || "Vật liệu"));
    syncAdminInfo();
    say(`Đã đổi tên thành "${name}".`);
  };

  const toggleHidden = (node: OutlineNode) => {
    const wasHidden = hidden.has(node.key);
    setNodeVisible(node, wasHidden);
    setHidden((prev) => {
      const next = new Set(prev);
      if (wasHidden) next.delete(node.key);
      else next.add(node.key);
      return next;
    });
  };

  /** Bảng "Cap" bên trái đọc lại từ vật liệu thật sau khi nắp bị chỉnh ở nơi khác. */
  const syncCapPanel = (id: number) => {
    const m = storeRef.current?.mats[id];
    if (!m || !capIdsRef.current.includes(id)) return;
    const f = readCapFinish(m);
    setCapFinish(f);
    setCapHex(f.color);
  };

  const changePlain = (id: number, k: string, value: number | string | boolean) => {
    const m = storeRef.current?.mats[id];
    if (!m) return;
    setPlain(m, k, value);
    plainKeepRef.current.set(id, readPlain(m));
    refreshPlain(id);
    if (capIdsRef.current.includes(id)) {
      setCapTouched(true);
      clearActive("cap");
      syncCapPanel(id);
    }
  };

  const resetPlainOne = (id: number) => {
    const m = storeRef.current?.mats[id];
    if (!m) return;
    resetPlain(m);
    plainKeepRef.current.delete(id);
    refreshPlain(id);
    syncCapPanel(id);
  };

  /** Nắp vừa được chỉnh bằng bảng "Cap" / thư viện: bỏ chỉnh tay cũ của vật liệu nắp và cập nhật bảng Vật liệu. */
  const afterCapEdit = () => {
    for (const id of capIdsRef.current) plainKeepRef.current.delete(id);
    refreshPlain(activeMat);
  };

  /* ----- màu nắp ----- */

  const changeCap = (hex: string) => {
    clearActive("cap");
    setCapHex(hex);
    setCapTouched(true);
    capKeepRef.current = hex;
    const store = storeRef.current;
    if (store) for (const id of capIdsRef.current) setPartColor(store, id, hex);
    setCapFinish((f) => ({ ...f, color: hex }));
    if (capFinishKeepRef.current) capFinishKeepRef.current = { ...capFinishKeepRef.current, color: hex };
    afterCapEdit();
  };

  const resetCap = () => {
    const store = storeRef.current;
    const base = capBaseRef.current;
    if (!store || !base) return;
    applyCapFinish(store.mats, capIdsRef.current, base);
    setCapFinish(base);
    setCapHex(base.color);
    setCapTouched(false);
    capKeepRef.current = null;
    capFinishKeepRef.current = null;
    clearActive("cap");
    afterCapEdit();
  };

  /* ----- thư viện vật liệu (mẫu Admin chỉnh sẵn) ----- */

  const loadPresets = useCallback(async () => {
    setPresetStatus("loading");
    try {
      setPresets(await listStudioPresets());
      setPresetStatus("ready");
    } catch (err) {
      console.error(err);
      setPresetStatus("error");
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void loadPresets(), 0);
    return () => window.clearTimeout(t);
  }, [loadPresets]);

  useEffect(() => {
    let cancelled = false;
    const t = window.setTimeout(() => {
      if (!user) {
        setStudioAdmin(false);
        return;
      }
      void isStudioAdmin().then((ok) => {
        if (!cancelled) setStudioAdmin(ok);
      });
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [user]);

  /** Chỉnh nắp bằng bảng của Admin: đổi vật liệu thật, nhớ lại để giữ khi nạp lại chai. */
  const changeCapFinish = (patch: Partial<CapFinish>) => {
    const store = storeRef.current;
    if (!store) return;
    const next = { ...capFinish, ...patch };
    clearActive("cap");
    setCapFinish(next);
    applyCapFinish(store.mats, capIdsRef.current, next);
    capFinishKeepRef.current = next;
    if (patch.color) {
      setCapHex(patch.color);
      setCapTouched(true);
      capKeepRef.current = patch.color;
    }
    afterCapEdit();
  };

  const applyPreset = (p: StudioPreset) => {
    const store = storeRef.current;
    if (!store) return;
    if (p.category === "cap") {
      if (!capIdsRef.current.length) {
        say("Mẫu chai này không có nắp.");
        return;
      }
      const f = cleanCapFinish(p.data);
      applyCapFinish(store.mats, capIdsRef.current, f);
      setCapFinish(f);
      setCapHex(f.color);
      setCapTouched(true);
      capKeepRef.current = f.color;
      capFinishKeepRef.current = f;
      afterCapEdit();
    } else {
      const cat = p.category;
      const targets = tunesRef.current.filter((e) => (cat === "water" ? e.baseKind === "water" : e.baseKind !== "water"));
      let applied: TuneEntry | null = null;
      for (const e of targets) if (applyLibraryTune(e, cat, p.data)) applied ??= e;
      if (!applied) {
        say(`Mẫu chai này không có ${cat === "water" ? "nước" : "vỏ chai"} để áp mẫu.`);
        return;
      }
      setTunes(tunesRef.current.map(tuneInfo));
      if (cat === "water") {
        const density = densityFromFactor(applied.densityFactor);
        const hex = typeof applied.params.color === "string" ? applied.params.color : "#bfe6ff";
        setWaterHex(hex);
        setWaterDensity(density);
        setWaterTouched(true);
        waterKeepRef.current = { touched: true, density };
      }
    }
    setActivePreset((a) => ({ ...a, [p.category]: p.id }));
    say(`Đã áp mẫu “${p.name}”.`);
  };

  const savePreset = async (category: PresetCategory, name: string) => {
    const store = storeRef.current;
    if (!store) return;
    let data: Record<string, unknown>;
    if (category === "cap") {
      if (!capIdsRef.current.length) {
        say("Mẫu chai này không có nắp để lưu.");
        return;
      }
      data = { ...readCapFinish(store.mats[capIdsRef.current[0] ?? -1]) };
    } else {
      const e = tunesRef.current.find((t) => (category === "water" ? t.baseKind === "water" : t.baseKind !== "water" && t.kind === category));
      if (!e) {
        say(
          category === "water"
            ? "Chai này không có nước để lưu."
            : `Vỏ chai đang ở chế độ ${category === "plastic" ? "Thủy tinh" : "Nhựa"}. Chuyển sang ${KIND_LABEL[category]} ở tab Vật liệu rồi lưu lại.`,
        );
        return;
      }
      data = { ...captureTune(e) };
    }
    try {
      const { replaced } = await saveStudioPreset(category, name, data);
      await loadPresets();
      say(replaced ? `Đã cập nhật mẫu “${name}” trong thư viện.` : `Đã lưu mẫu “${name}” vào thư viện.`);
    } catch (err) {
      console.error(err);
      say(adminErrorMessage(err));
    }
  };

  const renamePreset = async (p: StudioPreset, name: string) => {
    try {
      await renameStudioPreset(p.id, name);
      await loadPresets();
    } catch (err) {
      console.error(err);
      say(adminErrorMessage(err));
    }
  };

  const removePreset = async (p: StudioPreset) => {
    try {
      await deleteStudioPreset(p.id);
      setActivePreset((a) => (a[p.category] === p.id ? { ...a, [p.category]: undefined } : a));
      await loadPresets();
      say(`Đã xóa mẫu “${p.name}”.`);
    } catch (err) {
      console.error(err);
      say(adminErrorMessage(err));
    }
  };

  /* ----- nhãn ----- */

  /** Dán một canvas ảnh lên tất cả mesh nhãn. */
  const applyLabelCanvas = (canvas: HTMLCanvasElement): boolean => {
    const v = viewerRef.current;
    const store = storeRef.current;
    if (!v || !store || !labelIdsRef.current.length) return false;
    hoverRef.current = false;
    setHoverLabel(false);
    let ok = false;
    for (const id of labelIdsRef.current) {
      if (replaceImage(v, store, id, canvas)) {
        adjustImage(store, id, adjust);
        ok = true;
      }
    }
    if (!ok) {
      say("Chưa thay được ảnh cho nhãn này.");
      return false;
    }
    labelCanvasRef.current = canvas;
    setLabelOn(true);
    return true;
  };

  const readImage = async (file: File): Promise<HTMLCanvasElement | null> => {
    const problem = validateImageFile(file);
    if (problem) {
      say(problem.replace("chỉ nhận ảnh JPG, PNG hoặc WebP", "chỉ nhận ảnh PNG hoặc JPG"));
      return null;
    }
    try {
      return await prepareImage(file);
    } catch (e) {
      say(e instanceof Error ? e.message : "Không thể dùng ảnh này.");
      return null;
    }
  };

  /** Tải ảnh từ panel: mở khung căn chỉnh để đặt ảnh vào đúng vị trí trên nhãn. */
  const loadImage = async (file: File) => {
    if (!labelIdsRef.current.length) return;
    openLabelDialog();
    await pickForDialog(file);
  };

  /* ----- hộp thoại thay nhãn (mở khi bấm vào nhãn trong khung 3D) ----- */

  const clearPending = () => {
    setPending((p) => {
      if (p && p.url !== labelSession.current?.url) URL.revokeObjectURL(p.url);
      return null;
    });
  };

  const openLabelDialog = () => {
    const store = storeRef.current;
    const full = store ? (labelAspect(store, labelIdsRef.current) ?? 1.5) : 1.5;
    const v0 = viewerRef.current;
    const region = (store && v0 ? labelUvRegion(v0.root, store, labelIdsRef.current) : null) ?? { x: 0, y: 0, w: 100, h: 100 };
    uvRegionRef.current = region;
    // khung editor = vùng UV thật: tỉ lệ = tỉ lệ cả tấm × (rộng vùng / cao vùng)
    const asp = (full * region.w) / region.h;
    dialogAspectRef.current = asp;
    setDialogAspect(asp);
    // Có khung UV (SVG): lấy đúng tỉ lệ của SVG để khung, ảnh và texture khớp nhau.
    if (active?.uv) {
      void fetchUvAspect(active.uv).then((a) => {
        if (!a) return;
        dialogAspectRef.current = a;
        setDialogAspect(a);
      });
    }
    clearPending();
    const sess = labelSession.current;
    if (sess) {
      // mở lại ảnh đang dùng với đúng vị trí đã căn
      setPending({ canvas: sess.canvas, url: sess.url, name: sess.name });
      setPlacement(sess.placement);
      setFrameBg(sess.bg);
    }
    setLabelDialog(true);
  };

  useEffect(() => {
    openDialogRef.current = openLabelDialog;
  });

  useEffect(() => {
    if (!labelDialog) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") closeLabelDialog();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [labelDialog]);

  const closeLabelDialog = () => {
    setLabelDialog(false);
    setDialogDrag(false);
    clearPending();
  };

  const pickForDialog = async (file: File) => {
    setImageBusy(true);
    try {
      const canvas = await readImage(file);
      if (!canvas) return;
      setPending((p) => {
        if (p && p.url !== labelSession.current?.url) URL.revokeObjectURL(p.url);
        return { canvas, url: URL.createObjectURL(file), name: file.name };
      });
      setPlacement(fitRect(dialogAspectRef.current, canvas.width / canvas.height, "cover"));
    } finally {
      setImageBusy(false);
    }
  };

  const confirmLabelDialog = () => {
    if (!pending) return;
    const gpuMax = viewerRef.current?.renderer.capabilities.maxTextureSize ?? 4096;
    // Ảnh được đặt theo khung = vùng UV thật; đổi sang toạ độ trên cả tấm texture rồi mới vẽ.
    const rg = uvRegionRef.current;
    const texAspect = (dialogAspect * rg.h) / rg.w;
    const full: LabelRect = { x: rg.x + (placement.x * rg.w) / 100, y: rg.y + (placement.y * rg.h) / 100, w: (placement.w * rg.w) / 100, h: (placement.h * rg.h) / 100 };
    const composed = composeLabel(pending.canvas, texAspect, full, frameBg, gpuMax);
    if (applyLabelCanvas(composed)) {
      labelSession.current = { canvas: pending.canvas, url: pending.url, name: pending.name, placement, bg: frameBg };
      say("Đã thay nhãn chai.");
      if (labelIdsRef.current[0] !== undefined) chooseMat(labelIdsRef.current[0]);
      closeLabelDialog();
    }
  };

  const changeAdjust = (patch: Partial<ImageAdjust>) => {
    const next = { ...adjust, ...patch };
    setAdjust(next);
    const store = storeRef.current;
    if (store) for (const id of labelIdsRef.current) adjustImage(store, id, next);
  };

  const restoreLabel = () => {
    const store = storeRef.current;
    if (!store) return;
    for (const id of labelIdsRef.current) restoreImage(store, id);
    labelCanvasRef.current = null;
    labelSession.current = null;
    setLabelOn(false);
    setAdjust(DEFAULT_ADJUST);
  };

  const onImageDrop = (e: DragEvent) => {
    e.preventDefault();
    setImageDrag(false);
    const f = e.dataTransfer.files[0];
    if (f) void loadImage(f);
  };

  /* ----- góc nhìn, nền, ánh sáng ----- */

  const goView = (name: ViewName) => {
    const v = viewerRef.current;
    if (!v) return;
    stopFlyRef.current?.();
    stopFlyRef.current = flyTo(v, viewPose(v, name));
  };

  const resetView = () => {
    const v = viewerRef.current;
    const pose = poseRef.current;
    if (!v || !pose) return;
    stopFlyRef.current?.();
    stopFlyRef.current = flyTo(v, pose);
  };

  const toggleRotate = () => {
    const next = !autoRotate;
    setAutoRotate(next);
    if (viewerRef.current) viewerRef.current.controls.autoRotate = next;
  };

  const changeBg = (hex: string) => {
    setBgHex(hex);
    setBgTransparent(false);
    applyBackground(hex, false);
  };

  const changeTransparent = (on: boolean) => {
    setBgTransparent(on);
    applyBackground(bgHex, on);
  };

  const changeGrid = (on: boolean) => {
    setShowGrid(on);
    showGridRef.current = on;
    if (viewerRef.current?.grid) viewerRef.current.grid.visible = on && !bgTransparent;
  };

  /** Bấm một trục trên gizmo: camera chuyển sang nhìn theo trục đó. */
  const goAxis = useCallback((dir: AxisDir) => {
    const v = viewerRef.current;
    if (!v) return;
    const t = v.controls.target;
    const p = v.camera.position;
    const d = Math.hypot(p.x - t.x, p.y - t.y, p.z - t.z) || 1;
    const dz = Math.abs(dir[1]) > 0.99 ? 0.001 : 0;
    const len = Math.hypot(dir[0], dir[1], dir[2] + dz);
    stopFlyRef.current?.();
    stopFlyRef.current = flyTo(v, { pos: [t.x + (dir[0] / len) * d, t.y + (dir[1] / len) * d, t.z + ((dir[2] + dz) / len) * d], target: [t.x, t.y, t.z] });
  }, []);
  const getLabelMeshes = useCallback(() => labelMeshesRef.current ?? [], []);
  const getViewer = useCallback(() => viewerRef.current, []);

  const changeLite = (on: boolean) => {
    setLite(on);
    viewerRef.current?.setQuality?.(on ? "light" : "high");
  };

  const changeLight = (patch: Partial<LightState>) => {
    const next = { ...light, ...patch };
    setLight(next);
    lightRef.current = next;
    if (viewerRef.current) applyLight(viewerRef.current, next);
  };

  const changeExposure = (value: number) => {
    setExposure(value);
    if (viewerRef.current) viewerRef.current.renderer.toneMappingExposure = value;
  };

  /* ----- HDRI từ máy ----- */

  const pickHdri = (file: File | null) => {
    const model = adminModelRef.current?.id === modelId ? adminModelRef.current : STUDIO_MODELS.find((m) => m.id === modelId);
    if (!model) return;
    const prev = customHdriRef.current;
    if (file) {
      const lower = file.name.toLowerCase();
      const type = lower.endsWith(".exr") ? "exr" : lower.endsWith(".hdr") ? "hdr" : null;
      if (!type) {
        say("Chỉ nhận file .hdr hoặc .exr.");
        return;
      }
      if (file.size > 100 * 1024 * 1024) {
        say("File HDRI quá nặng (trên 100 MB). Hãy dùng bản 2K hoặc 4K.");
        return;
      }
      customHdriRef.current = { url: URL.createObjectURL(file), type, name: file.name };
      setHdriName(file.name);
    } else {
      customHdriRef.current = null;
      setHdriName(null);
    }
    if (prev) URL.revokeObjectURL(prev.url);
    void loadModel(model);
  };

  /* ----- đặt lại tất cả ----- */

  useEffect(() => {
    if (!confirmReset) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setConfirmReset(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirmReset]);

  const resetAll = () => {
    setConfirmReset(false);
    const v = viewerRef.current;
    const store = storeRef.current;
    if (!v || !store) return;
    resetAllParts(store);
    for (const e of tunesRef.current) resetTune(e);
    setTunes(tunesRef.current.map(tuneInfo));
    labelCanvasRef.current = null;
    labelSession.current = null;
    setLabelOn(false);
    setAdjust(DEFAULT_ADJUST);
    const waterMat = store.mats.find((m) => m.userData?.rvKind === "water");
    setWaterHex(waterMat?.attenuationColor ? `#${waterMat.attenuationColor.getHexString()}` : "#bfe6ff");
    setWaterDensity(0.5);
    setWaterTouched(false);
    const capMat = store.mats[capIdsRef.current[0] ?? -1];
    setCapHex(capMat?.color ? `#${capMat.color.getHexString()}` : "#111827");
    setCapTouched(false);
    capKeepRef.current = null;
    capFinishKeepRef.current = null;
    if (capBaseRef.current) {
      applyCapFinish(store.mats, capIdsRef.current, capBaseRef.current);
      setCapFinish(capBaseRef.current);
    }
    for (const m of store.mats) resetPlain(m);
    plainKeepRef.current = new Map();
    const showAll = (ns: OutlineNode[]) => {
      for (const n of ns) {
        setNodeVisible(n, true);
        showAll(n.children);
      }
    };
    showAll(outline);
    setHidden(new Set());
    refreshPlain(activeMat);
    setActivePreset({});
    waterKeepRef.current = { touched: false, density: 0.5 };
    const defaultBg = BG_COLORS[0] ?? "#ffffff";
    setBgHex(defaultBg);
    setBgTransparent(false);
    applyBackground(defaultBg, false);
    setExposure(1);
    v.renderer.toneMappingExposure = 1;
    lightRef.current = null;
    setLight(lightBaseRef.current);
    applyLight(v, lightBaseRef.current);
    setAutoRotate(false);
    v.controls.autoRotate = false;
    resetView();
    say("Đã đặt lại tất cả.");
  };

  /* ----- lịch sử: hoàn tác / làm lại (giữ tối đa HISTORY_MAX bước) ----- */

  const HISTORY_MAX = 10;
  const historyRef = useRef<{ viewer: Viewer | null; steps: { sig: string; data: ReturnType<typeof takeSnapshot> }[]; at: number; restored: boolean }>({ viewer: null, steps: [], at: 0, restored: false });
  const canvasIds = useRef(new WeakMap<HTMLCanvasElement, number>());
  const [historyNav, setHistoryNav] = useState({ undo: false, redo: false });

  const takeSnapshot = () => {
    const mats = storeRef.current?.mats ?? [];
    return {
      tunes: tunesRef.current.map((e) => ({ id: e.id, kind: e.kind, params: { ...e.params }, df: e.densityFactor, over: { ...e.over } })),
      plain: mats.flatMap((m, id) => (tunesRef.current.some((t) => t.mat === m) ? [] : [{ id, values: readPlain(m) }])),
      hidden: [...hidden],
      label: { canvas: labelCanvasRef.current, session: labelSession.current, adjust: { ...adjust } },
      cap: { hex: capHex, finish: { ...capFinish }, touched: capTouched, keep: capKeepRef.current, keepFinish: capFinishKeepRef.current },
      water: { hex: waterHex, density: waterDensity, touched: waterTouched, keep: { ...waterKeepRef.current } },
      scene: { bgHex, bgTransparent, exposure, light: { ...light } },
    };
  };

  const signature = (d: ReturnType<typeof takeSnapshot>) => {
    const c = d.label.canvas;
    if (c && !canvasIds.current.has(c)) canvasIds.current.set(c, Math.random());
    return JSON.stringify({ ...d, label: { id: c ? canvasIds.current.get(c) : 0, adjust: d.label.adjust } });
  };

  const syncNav = () => {
    const h = historyRef.current;
    const next = { undo: h.at > 0, redo: h.at < h.steps.length - 1 };
    setHistoryNav((n) => (n.undo === next.undo && n.redo === next.redo ? n : next));
  };

  const recordStep = () => {
    const v = viewerRef.current;
    if (!v || phase !== "ready") return;
    const h = historyRef.current;
    const data = takeSnapshot();
    const step = { sig: signature(data), data };
    if (h.viewer !== v) {
      historyRef.current = { viewer: v, steps: [step], at: 0, restored: false };
    } else if (h.restored) {
      h.steps[h.at] = step;
      h.restored = false;
    } else if (h.steps[h.at]?.sig !== step.sig) {
      h.steps = [...h.steps.slice(0, h.at + 1), step].slice(-(HISTORY_MAX + 1));
      h.at = h.steps.length - 1;
    }
    syncNav();
  };

  // ghi một bước khi người dùng ngừng thao tác (kéo thanh trượt chỉ tính một bước)
  useEffect(() => {
    const timer = window.setTimeout(recordStep, 350);
    return () => window.clearTimeout(timer);
  });

  const restoreSnapshot = (d: ReturnType<typeof takeSnapshot>) => {
    const v = viewerRef.current;
    const store = storeRef.current;
    if (!v || !store) return;
    for (const t of d.tunes) {
      const e = tunesRef.current.find((x) => x.id === t.id);
      if (!e) continue;
      e.kind = t.kind;
      e.params = { ...t.params };
      e.densityFactor = t.df;
      e.over = { ...t.over };
      applyTune(e);
    }
    setTunes(tunesRef.current.map(tuneInfo));
    if (d.label.canvas !== labelCanvasRef.current) {
      if (d.label.canvas) applyLabelCanvas(d.label.canvas);
      else {
        for (const id of labelIdsRef.current) restoreImage(store, id);
        labelCanvasRef.current = null;
        setLabelOn(false);
      }
    }
    labelSession.current = d.label.session;
    setAdjust(d.label.adjust);
    if (d.label.canvas) for (const id of labelIdsRef.current) adjustImage(store, id, d.label.adjust);
    for (const { id, values } of d.plain) {
      const m = store.mats[id];
      if (!m) continue;
      applyPlainValues(m, values);
      plainKeepRef.current.set(id, values);
    }
    const hide = new Set(d.hidden);
    const show = (nodes: OutlineNode[]) => {
      for (const n of nodes) {
        setNodeVisible(n, !hide.has(n.key));
        show(n.children);
      }
    };
    show(outline);
    setHidden(hide);
    setCapHex(d.cap.hex);
    setCapFinish(d.cap.finish);
    setCapTouched(d.cap.touched);
    capKeepRef.current = d.cap.keep;
    capFinishKeepRef.current = d.cap.keepFinish;
    setWaterHex(d.water.hex);
    setWaterDensity(d.water.density);
    setWaterTouched(d.water.touched);
    waterKeepRef.current = { ...d.water.keep };
    setBgHex(d.scene.bgHex);
    setBgTransparent(d.scene.bgTransparent);
    applyBackground(d.scene.bgHex, d.scene.bgTransparent);
    setExposure(d.scene.exposure);
    v.renderer.toneMappingExposure = d.scene.exposure;
    lightRef.current = d.scene.light;
    setLight(d.scene.light);
    applyLight(v, d.scene.light);
    refreshPlain(activeMat);
    setActivePreset({});
  };

  const stepHistory = (dir: -1 | 1) => {
    recordStep(); // ghi nốt thao tác vừa làm trước khi lùi / tiến
    const h = historyRef.current;
    const target = h.steps[h.at + dir];
    if (!target || h.viewer !== viewerRef.current) return;
    h.at += dir;
    h.restored = true;
    restoreSnapshot(target.data);
    syncNav();
  };

  // Ctrl/Cmd + Z: hoàn tác, Ctrl/Cmd + Shift + Z hoặc Ctrl + Y: làm lại
  const stepRef = useRef(stepHistory);
  useEffect(() => {
    stepRef.current = stepHistory;
  });
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (boothOpenRef.current || !(e.ctrlKey || e.metaKey) || (k !== "z" && k !== "y")) return;
      if ((e.target as HTMLElement | null)?.closest("input[type=text], input[type=number], textarea")) return;
      e.preventDefault();
      stepRef.current(k === "y" || e.shiftKey ? 1 : -1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /* ----- xuất ảnh ----- */

  const logExport = (method: StudioExportMethod) => {
    const model = adminModelRef.current?.id === modelId ? adminModelRef.current : STUDIO_MODELS.find((m) => m.id === modelId);
    void recordStudioExport({ modelName: model?.name ?? modelId, method, size: exportSize, transparent: exportTransparent || bgTransparent });
  };

  const doExport = async (mode: "save" | "copy") => {
    const v = viewerRef.current;
    const host = hostRef.current;
    const col = bgColorRef.current;
    if (!v || !host || !col) return;
    setExporting(mode);
    const gridWas = v.grid?.visible ?? false;
    if (v.grid) v.grid.visible = false;
    hoverRef.current = false;
    setHoverLabel(false);
    try {
      // Cho trình duyệt kịp vẽ trạng thái "đang xuất" trước khi tác vụ nặng bắt đầu.
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      const side = Math.round(Math.min(host.clientWidth, host.clientHeight) * frameScale);
      const blob = await renderToBlob(v, host, exportSize, exportTransparent || bgTransparent, col, !bgTransparent, exportSamples, side);
      if (mode === "copy") {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        logExport("copy");
        say("Đã sao chép ảnh vào bộ nhớ tạm.");
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = exportFileName();
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
        logExport("download");
        say("Đã tạo ảnh PNG.");
      }
    } catch (e) {
      console.error(e);
      say(
        e instanceof Error && e.message
          ? e.message
          : mode === "copy"
            ? "Trình duyệt không cho sao chép ảnh. Hãy dùng nút Tải ảnh PNG."
            : "Không xuất được ảnh. Hãy thử kích thước nhỏ hơn.",
      );
    } finally {
      if (v.grid) v.grid.visible = gridWas;
      setExporting(null);
    }
  };

  /* ----- xem trước ảnh xuất + kéo thả ----- */

  // Đang thao tác thì dựng bản nhỏ cho nhẹ; đứng yên một lúc thì dựng sẵn bản đầy đủ để kéo hoặc chép.
  const previewDirty = useRef(true);
  const previewRun = useRef<() => Promise<void>>(async () => {});
  const previewPose = useRef("");
  const previewBusy = useRef(false);
  const previewUrl = useRef("");
  const changedAt = useRef(0);
  const hqFile = useRef<File | null>(null);

  // Đang tự xoay thì tạm dừng khi trỏ vào khung, để ảnh đứng yên mà kéo.
  const pauseSpin = (on: boolean) => {
    if (viewerRef.current) viewerRef.current.controls.autoRotate = on ? false : autoRotate;
  };

  const onPreviewDrag = (e: DragEvent<HTMLImageElement>) => {
    const file = hqFile.current;
    if (!file) {
      e.preventDefault();
      return;
    }
    e.dataTransfer.effectAllowed = "copy";
    // Chrome / Edge: thả ra Desktop, thư mục hoặc ứng dụng khác sẽ thành file PNG.
    e.dataTransfer.setData("DownloadURL", `image/png:${file.name}:${previewUrl.current}`);
    e.dataTransfer.items.add(file); // thả vào trang web khác (Canva, Figma...)
  };

  useEffect(() => {
    previewDirty.current = true; // mọi thay đổi cài đặt đều render lại component
    previewRun.current = async () => {
      const v = viewerRef.current;
      const host = hostRef.current;
      const col = bgColorRef.current;
      if (boothOpenRef.current || previewBusy.current || !v || !host || !col || phase !== "ready" || exporting !== null || labelDialog || document.hidden) return;
      const imgs = [...document.querySelectorAll<HTMLImageElement>("img[data-export-preview]")].filter((c) => c.offsetParent !== null);
      if (!imgs.length) return;
      const pose = JSON.stringify([readPose(v), host.clientWidth, host.clientHeight]);
      const changed = previewDirty.current || pose !== previewPose.current;
      const hq = !changed && !hqFile.current && Date.now() - changedAt.current > 500;
      if (changed) changedAt.current = Date.now();
      if (!changed && !hq) return;
      previewBusy.current = true;
      previewDirty.current = false;
      previewPose.current = pose;
      hqFile.current = null;
      const setReady = (ready: boolean) => {
        for (const img of imgs) {
          img.draggable = ready;
          img.toggleAttribute("data-ready", ready);
        }
      };
      setReady(false);
      try {
        const side = Math.round(Math.min(host.clientWidth, host.clientHeight) * frameScale);
        const gridWas = v.grid?.visible ?? false;
        if (v.grid) v.grid.visible = false;
        // Phần dựng ảnh chạy đồng bộ; vẽ lại khung 3D ngay trong cùng tác vụ để không bị nháy.
        const job = renderToBlob(v, host, hq ? exportSize : PREVIEW_PX, exportTransparent || bgTransparent, col, !bgTransparent, hq ? exportSamples : 1, side);
        if (v.grid) v.grid.visible = gridWas;
        v.renderer.render(v.scene, v.camera);
        const blob = await job;
        // cài đặt đổi trong lúc dựng thì bỏ bản này, vòng sau dựng lại
        if (hq && previewDirty.current) return;
        const url = URL.createObjectURL(blob);
        for (const img of imgs) img.src = url;
        if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
        previewUrl.current = url;
        if (hq) hqFile.current = new File([blob], exportFileName(), { type: "image/png" });
        setReady(hq);
      } catch (e) {
        console.warn(e);
        changedAt.current = Date.now() + 5000; // lỗi thì chờ một lúc rồi mới thử lại
      } finally {
        previewBusy.current = false;
      }
    };
  });
  useEffect(() => {
    let timer = 0;
    let alive = true;
    const loop = async () => {
      await previewRun.current();
      if (alive) timer = window.setTimeout(loop, 300);
    };
    void loop();
    return () => {
      alive = false;
      window.clearTimeout(timer);
      if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    };
  }, []);

  /* ---------- nhập GLB mới và xuất gói chai (chỉ admin) ---------- */

  const syncAdminInfo = () => {
    const a = adminRef.current;
    setAdminInfo(a ? { ...a } : null);
  };

  /** Dựng config.json từ trạng thái hiện tại: góc nhìn đang thấy + thông số các vật liệu nước / nhựa / thủy tinh. */
  const buildAdminConfig = (a: AdminSession, v: Viewer, skipIx: number[] = []): Record<string, unknown> => {
    const pose = readPose(v);
    const prevCam = (a.cfg.camera ?? {}) as Record<string, unknown>;
    const entries = tunesRef.current.filter((e) => !skipIx.includes(e.mat.userData.rvIndex as number));
    return {
      ...a.cfg,
      app: "material-studio",
      version: 2,
      scene: a.cfg.scene ?? { env: "hdri", envGain: 1, exposure: 1, tone: "Neutral", bgMode: "color", bg: "#ffffff", backdrop: "none", autoRotate: false, wire: false, hdriBg: false },
      camera: { position: pose.pos, target: pose.target, fov: typeof v.camera.fov === "number" ? v.camera.fov : typeof prevCam.fov === "number" ? prevCam.fov : 30 },
      materials: configMaterials(entries),
    };
  };

  const liveMats = (): LiveMat[] => (storeRef.current?.mats ?? []).map(liveOf).filter((x): x is LiveMat => x !== null);

  /** Nạp (hoặc nạp lại) tệp đang chỉnh từ bản đã lưu trong phiên, qua đường dẫn blob. */
  const loadAdmin = async (a: AdminSession, opts: { fresh?: number[]; keepSelection?: boolean } = {}) => {
    const glb = new Blob([packGlb({ json: a.json, bin: a.bin }) as unknown as BlobPart], { type: "model/gltf-binary" });
    const cfg = new Blob([JSON.stringify(a.cfg)], { type: "application/json" });
    const urls = [URL.createObjectURL(glb), URL.createObjectURL(cfg)];
    const prevUrls = adminUrlsRef.current;
    adminUrlsRef.current = urls;
    if (adminUvUrlRef.current) URL.revokeObjectURL(adminUvUrlRef.current);
    adminUvUrlRef.current = a.uv ? URL.createObjectURL(new Blob([a.uv], { type: "image/svg+xml" })) : null;
    const model: StudioModel = {
      id: `admin-${++adminSeqRef.current}`,
      name: a.name,
      description: "Chai đang nhập (chưa có trong danh mục).",
      glb: urls[0] as string,
      config: urls[1] as string,
      labelMesh: a.labelMesh,
      capMesh: a.capMesh,
      uv: adminUvUrlRef.current ?? undefined,
    };
    adminModelRef.current = model;
    setAdminModel(model);
    adminFreshRef.current = new Set(opts.fresh ?? []);
    await loadModel(model, { keepSelection: opts.keepSelection });
    for (const u of prevUrls) URL.revokeObjectURL(u);
  };

  /** Ghi các chỉnh đang thấy trên màn hình vào bản của phiên (không nạp lại). */
  const snapshotAdmin = () => {
    const a = adminRef.current;
    const v = viewerRef.current;
    if (!a || !v || adminModelRef.current?.id !== modelId) return;
    a.json = bakeMaterials(a.json, liveMats(), { keepIndex: true });
    a.cfg = buildAdminConfig(a, v);
  };

  /** Ghi các chỉnh hiện tại vào tệp rồi nạp lại (cần khi đổi loại vật liệu hoặc đổi mesh nhãn / nắp). */
  const commitAdmin = async (patch: Partial<Pick<AdminSession, "labelMesh" | "capMesh">> = {}, kinds: Record<number, MatKind> = {}, fresh: number[] = []) => {
    const a = adminRef.current;
    const v = viewerRef.current;
    if (!a || !v || adminModelRef.current?.id !== modelId) return;
    a.json = bakeMaterials(a.json, liveMats(), { keepIndex: true, kinds });
    a.cfg = buildAdminConfig(a, v, Object.keys(kinds).map(Number));
    Object.assign(a, patch);
    setAdminBusy(true);
    try {
      await loadAdmin(a, { fresh, keepSelection: true });
    } finally {
      setAdminBusy(false);
      syncAdminInfo();
    }
  };

  const changeMatKind = (id: number, kind: MatKind) => {
    const ix = storeRef.current?.mats[id]?.userData.rvIndex;
    if (typeof ix !== "number") return;
    void commitAdmin({}, { [ix]: kind }, kind === "none" ? [] : [ix]);
  };

  /** Admin chọn vật liệu cho một phần; "Nhôm" là vật liệu Cơ bản với bộ thông số kim loại. */
  const pickAdminMaterial = (id: number, k: MatKind | "aluminum") => {
    if (k !== "aluminum") {
      changeMatKind(id, k);
      return;
    }
    if (tunesRef.current.some((t) => t.id === id)) {
      adminPlainRef.current.set(id, ALUMINUM);
      changeMatKind(id, "none");
      return;
    }
    for (const [key, v] of Object.entries(ALUMINUM)) changePlain(id, key, v);
  };

  const importAdmin = async (files: File[]) => {
    const glbFile = files.find((f) => f.name.toLowerCase().endsWith(".glb"));
    if (!glbFile) {
      say("Hãy chọn một tệp .glb.");
      return;
    }
    if (glbFile.size > 80 * 1024 * 1024) {
      say("Tệp GLB quá nặng (trên 80 MB). Hãy giảm kích thước ảnh nhúng hoặc số mặt rồi thử lại.");
      return;
    }
    setAdminBusy(true);
    try {
      const parts = parseGlb(await glbFile.arrayBuffer());
      const prepared = prepareImport(parts.json);
      // gợi ý ban đầu: thân chai là nhựa, phần nước là nước (đổi lại được ở tab Vật liệu)
      const guessed = guessKinds(prepared);
      const json = convertKinds(prepared, guessed);
      let uv: string | null = null;
      const svgFile = files.find((f) => f.name.toLowerCase().endsWith(".svg"));
      if (svgFile) {
        try {
          uv = cleanUvSvg(await svgFile.text()).svg;
        } catch (err) {
          say(err instanceof Error ? `Khung UV: ${err.message}` : "Không đọc được tệp SVG đi kèm.");
        }
      }
      let cfg: Record<string, unknown> = {};
      const cfgFile = files.find((f) => f.name.toLowerCase().endsWith(".json"));
      if (cfgFile) {
        try {
          const o: unknown = JSON.parse(await cfgFile.text());
          if (o && typeof o === "object" && !Array.isArray(o)) cfg = o as Record<string, unknown>;
        } catch {
          say("Không đọc được tệp .json đi kèm nên dùng cấu hình mặc định.");
        }
      }
      // đoán mesh nhãn / nắp theo tên nút trong tệp
      const nodeNames = ((json.nodes as { name?: string }[] | undefined) ?? []).map((n) => (typeof n.name === "string" ? sanitizeNodeName(n.name) : "")).filter(Boolean);
      const guess = (keys: string[]) => nodeNames.find((n) => keys.some((k) => foldText(n).includes(k))) ?? "";
      const base = glbFile.name.replace(/\.glb$/i, "");
      const a: AdminSession = {
        fileName: glbFile.name,
        slug: slugify(base),
        name: base.replace(/[-_]+/g, " ").trim() || "Chai mới",
        json,
        bin: parts.bin,
        cfg,
        labelMesh: guess(["nhan", "label"]),
        capMesh: guess(["nap", "cap", "lid"]),
        sizeMb: glbFile.size / (1024 * 1024),
        uv,
      };
      adminRef.current = a;
      await loadAdmin(a, { fresh: Object.keys(guessed).map(Number) });
      syncAdminInfo();
      setTab("model");
      const found = Object.values(guessed).length;
      say(found ? "Đã mở GLB và tự đoán loại vật liệu (thân là nhựa, nước là nước). Chọn phần trong Object để đổi lại hoặc chỉnh." : "Đã mở GLB. Chọn từng phần trong Object, chọn \"Vật liệu\" ở tab Vật liệu để có bảng Nhựa / Kính / Nước.");
    } catch (e) {
      console.error(e);
      say(e instanceof GlbError ? e.message : "Không mở được tệp GLB này.");
    } finally {
      setAdminBusy(false);
    }
  };

  /** Đặt / xóa khung UV của chai đang chỉnh (không nạp lại model). */
  const setAdminUv = async (file: File | null) => {
    const a = adminRef.current;
    const m = adminModelRef.current;
    if (!a || !m) return;
    let svg: string | null = null;
    if (file) {
      try {
        if (!/\.svg$/i.test(file.name) && file.type !== "image/svg+xml") throw new Error("Hãy chọn tệp .svg.");
        const clean = cleanUvSvg(await file.text());
        svg = clean.svg;
        const asp = dialogAspectRef.current;
        dialogAspectRef.current = clean.aspect;
        setDialogAspect(clean.aspect);
        if (Math.abs(clean.aspect / asp - 1) > 0.05) say(`Đã nhận khung UV. Tỉ lệ SVG (${clean.aspect.toFixed(2)}) khác tỉ lệ ảnh nhãn gốc (${asp.toFixed(2)}): UV editor sẽ dùng tỉ lệ của SVG để khung không bị méo.`);
        else say("Đã nhận khung UV. Mở UV editor để xem, rồi xuất gói chai.");
      } catch (err) {
        say(err instanceof Error ? err.message : "Không đọc được tệp SVG.");
        return;
      }
    } else say("Đã bỏ khung UV.");
    if (adminUvUrlRef.current) URL.revokeObjectURL(adminUvUrlRef.current);
    adminUvUrlRef.current = svg ? URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" })) : null;
    a.uv = svg;
    const next: StudioModel = { ...m, uv: adminUvUrlRef.current ?? undefined };
    adminModelRef.current = next;
    setAdminModel(next);
    setUvShow(true);
    syncAdminInfo();
  };

  const captureThumb = async (): Promise<Uint8Array | null> => {
    const v = viewerRef.current;
    const host = hostRef.current;
    const col = bgColorRef.current;
    if (!v || !host || !col) return null;
    const gridWas = v.grid?.visible ?? false;
    if (v.grid) v.grid.visible = false;
    try {
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      const side = Math.round(Math.min(host.clientWidth, host.clientHeight) * frameScale);
      const blob = await renderToBlob(v, host, 256, true, col, false, 1, side);
      return new Uint8Array(await blob.arrayBuffer());
    } catch {
      return null; // ảnh nhỏ là tùy chọn
    } finally {
      if (v.grid) v.grid.visible = gridWas;
    }
  };

  const exportAdmin = async () => {
    const a = adminRef.current;
    const v = viewerRef.current;
    if (!a || !v || adminModelRef.current?.id !== modelId) return;
    setAdminBusy(true);
    try {
      const json = bakeMaterials(a.json, liveMats(), { keepIndex: false });
      const glb = packGlb({ json, bin: a.bin });
      const cfg = buildAdminConfig(a, v);
      const enc = new TextEncoder();
      const dir = `public/3d-studio/models/${a.slug}`;
      const files: ZipFile[] = [
        { name: `${dir}/model.glb`, data: glb },
        { name: `${dir}/config.json`, data: enc.encode(JSON.stringify(cfg, null, 2)) },
      ];
      const thumb = await captureThumb();
      if (thumb) files.push({ name: `${dir}/thumb.png`, data: thumb });
      if (a.uv) files.push({ name: `${dir}/uv.svg`, data: enc.encode(a.uv) });
      const entry = [
        "  {",
        `    id: ${JSON.stringify(a.slug)},`,
        `    name: ${JSON.stringify(a.name)},`,
        '    description: "",',
        `    glb: \`\${folder(${JSON.stringify(a.slug)})}/model.glb\`,`,
        `    config: \`\${folder(${JSON.stringify(a.slug)})}/config.json\`,`,
        ...(thumb ? [`    thumb: \`\${folder(${JSON.stringify(a.slug)})}/thumb.png\`,`] : []),
        ...(a.uv ? [`    uv: \`\${folder(${JSON.stringify(a.slug)})}/uv.svg\`,`] : []),
        `    labelMesh: ${JSON.stringify(a.labelMesh)},`,
        `    capMesh: ${JSON.stringify(a.capMesh)},`,
        "  },",
      ].join("\n");
      const guide = [
        `GÓI CHAI: ${a.name}`,
        "",
        "1) Giải nén gói này vào thư mục gốc của dự án. Các tệp sẽ nằm trong:",
        `   ${dir}/  (model.glb, config.json${thumb ? ", thumb.png" : ""}${a.uv ? ", uv.svg" : ""})`,
        "",
        "2) Mở src/lib/studio-3d-catalog.ts và thêm mục sau vào mảng STUDIO_MODELS:",
        "",
        entry,
        "",
        "3) Đẩy lên GitHub để Vercel triển khai lại. Chai mới sẽ hiện trong danh sách Mẫu chai.",
        "",
        a.labelMesh ? "" : "Lưu ý: chưa chọn mesh nhãn, nên chai này chưa dùng được tính năng thay nhãn.",
        a.capMesh ? "" : "Lưu ý: chưa chọn mesh nắp, nên chai này chưa đổi được màu nắp.",
      ]
        .filter((l, i, arr) => !(l === "" && arr[i - 1] === ""))
        .join("\n");
      files.push({ name: "HUONG-DAN.txt", data: enc.encode(guide) });

      const zip = makeZip(files);
      const url = URL.createObjectURL(new Blob([zip as unknown as BlobPart], { type: "application/zip" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `${a.slug}.zip`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
      say("Đã xuất gói chai. Mở HUONG-DAN.txt trong gói để xem cách đưa lên web.");
    } catch (e) {
      console.error(e);
      say("Không xuất được gói chai. Hãy thử lại.");
    } finally {
      setAdminBusy(false);
    }
  };

  /* ---------- giao diện ---------- */

  // đang đổi mẫu: giữ nguyên giao diện của mẫu cũ (không ẩn / làm mờ nút) cho tới khi mẫu mới xong
  const switching = phase === "loading" && snap !== null;
  const ready = phase === "ready" || switching;
  const busy = phase === "loading" && !switching;
  const active = adminModel && adminModel.id === modelId ? adminModel : STUDIO_MODELS.find((m) => m.id === modelId);
  const adminLoaded = studioAdmin && adminModel !== null && adminModel.id === modelId;

  const allTabs: { id: TabId; label: string; icon: ReactNode }[] = [
    { id: "model", label: "Chai", icon: <CubeIcon className="h-[18px] w-[18px]" /> },
    { id: "material", label: "Vật liệu", icon: <LayersIcon className="h-[18px] w-[18px]" /> },
    { id: "export", label: "Xem trước & xuất", icon: <DownloadIcon className="h-[18px] w-[18px]" /> },
  ];
  const tabs = ready ? allTabs : allTabs.slice(0, 1);
  const cur = tabs.find((t) => t.id === tab)?.id ?? "model";

  const iconBtn =
    "grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-600 transition hover:bg-slate-100 hover:text-slate-950 disabled:cursor-not-allowed disabled:opacity-40";

  const selNode = outline.find((n) => selKey !== null && (n.key === selKey || selKey.startsWith(`${n.key}/`))) ?? outline.find((n) => activeMat !== null && n.matIds.includes(activeMat)) ?? outline[0] ?? null;
  const selId = selNode ? (activeMat !== null && selNode.matIds.includes(activeMat) ? activeMat : (selNode.matIds[0] ?? null)) : null;
  const selTune = selId !== null ? (tunes.find((t) => t.id === selId) ?? null) : null;
  const selIsLabel = selId !== null && labelMatIds.includes(selId);
  const selIsCap = selId !== null && capMatIds.includes(selId);
  const selIsWater = selTune?.kind === "water";
  const libCat: PresetCategory = selIsWater ? "water" : selIsCap ? "cap" : presetCat === "glass" ? "glass" : "plastic";
  const libCats: PresetCategory[] = selIsWater ? ["water"] : selIsCap ? ["cap"] : ["plastic", "glass"];

  const presetsBlock = (
    <BPanel title="Presets" defaultOpen={false}>
      <PresetLibrary
        ready={ready}
        isAdmin={studioAdmin}
        status={presetStatus}
        presets={presets}
        category={libCat}
        cats={libCats}
        onCategory={setPresetCat}
        available={{
          water: hasWater,
          plastic: tunes.some((t) => t.canSwitch),
          glass: tunes.some((t) => t.canSwitch),
          cap: hasCap,
        }}
        activeId={activePreset[libCat] ?? null}
        onApply={applyPreset}
        onSave={savePreset}
        onRename={renamePreset}
        onDelete={removePreset}
        onRetry={() => void loadPresets()}
      />
    </BPanel>
  );

  const B_BTN_DARK = "bg-black text-white hover:bg-slate-700 disabled:bg-slate-300";

  const previewPanel = (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      <div className="shrink-0 space-y-2 border-b border-slate-200 p-2.5">
        <div
          className="relative aspect-square w-full overflow-hidden rounded-lg border border-slate-200"
          style={{ background: "repeating-conic-gradient(#e5e7eb 0% 25%, #fff 0% 50%) 0 0 / 16px 16px" }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            data-export-preview
            alt=""
            aria-label="Xem trước ảnh xuất, kéo để thả ảnh sang ứng dụng khác"
            draggable={false}
            className="h-full w-full object-contain data-[ready]:cursor-grab data-[ready]:active:cursor-grabbing"
            onPointerEnter={() => pauseSpin(true)}
            onPointerLeave={() => pauseSpin(false)}
            onDragEnd={(e) => {
              pauseSpin(false);
              // "none" = kéo rồi bỏ, ảnh không được thả đi đâu cả.
              if (e.dataTransfer.dropEffect !== "none") logExport("drag");
            }}
            onDragStart={onPreviewDrag}
          />
        </div>
        <div className="flex gap-1.5">
          <button type="button" disabled={!ready || exporting !== null} onClick={() => void doExport("save")} className={`${btnPrimary} flex-1`}>
            <DownloadIcon className="h-4 w-4" />
            {exporting === "save" ? "Đang xuất…" : "Xuất PNG"}
          </button>
          {canCopy && (
            <button type="button" disabled={!ready || exporting !== null} onClick={() => void doExport("copy")} title="Sao chép ảnh" aria-label="Sao chép ảnh" className={btn}>
              <CopyImageIcon className="h-[18px] w-[18px]" />
            </button>
          )}
        </div>
      </div>
      {ready && (
        <div className="min-h-0 flex-1 overflow-y-auto p-2.5 [scrollbar-color:#cbd5e1_transparent] [scrollbar-width:thin]">
            <>
              <BPanel title="Ảnh xuất">
                <BSeg
                  label="Cạnh (px)"
                  value={exportSize}
                  options={EXPORT_SIZES.map((s) => ({
                    value: s as number,
                    label: String(s),
                    disabled: s > sizeLimit,
                    title: s > sizeLimit ? "Thiết bị này không đủ sức xuất cỡ này" : undefined,
                  }))}
                  onChange={setExportSize}
                />
                <BSeg label="Độ mịn" value={exportSamples} options={EXPORT_SAMPLES.map((q) => ({ value: q.n as number, label: q.label }))} onChange={setExportSamples} />
                <BCheck label="Nền trong suốt" checked={exportTransparent || bgTransparent} disabled={bgTransparent} onChange={setExportTransparent} />
              </BPanel>
            </>
            <>
              <BPanel title="Ánh sáng">
                <BSlider label="Độ sáng" value={exposure} min={0.6} max={1.6} step={0.01} display={`${Math.round(exposure * 100)}%`} onChange={changeExposure} />
                <BSlider label="Môi trường" value={light.gain} min={0.2} max={2.5} step={0.01} display={`${Math.round(light.gain * 100)}%`} onChange={(gain) => changeLight({ gain })} />
                <BSlider label="Hướng sáng" value={light.rotate} min={-180} max={180} step={1} display={`${light.rotate}°`} onChange={(rotate) => changeLight({ rotate })} />
                <BSeg
                  label="Kiểu màu"
                  value={light.tone}
                  options={(["Neutral", "ACES", "AgX"] as const).map((t) => ({ value: t, label: TONE_LABEL[t] }))}
                  onChange={(tone) => changeLight({ tone })}
                />
                <BRow label="HDRI">
                  <div className="flex items-center gap-1">
                    <label className={`${B_BTN} cursor-pointer`} title=".hdr / .exr">
                      <span className="truncate">{hdriName ?? "Chọn file"}</span>
                <input
                  type="file"
                  accept=".hdr,.exr"
                  className="sr-only"
                  tabIndex={-1}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (f) pickHdri(f);
                  }}
                />
                    </label>
                    {hdriName && (
                      <button type="button" onClick={() => pickHdri(null)} title="Bỏ HDRI" aria-label="Bỏ HDRI" className="grid h-6 w-6 shrink-0 place-items-center rounded-[5px] bg-slate-100 text-[13px] leading-none text-slate-700 hover:bg-slate-200">
                        ×
                      </button>
                    )}
                  </div>
                </BRow>
              </BPanel>
            </>
        </div>
      )}
    </div>
  );

  return (
    <div className="fixed inset-x-0 bottom-0 top-[calc(3.5rem+1px)] z-10 flex flex-col bg-slate-100 text-slate-900 lg:grid lg:grid-cols-[17rem_minmax(0,1fr)_21rem] lg:grid-rows-[minmax(0,1fr)]">
      {/* ===== Cột trái: xem trước + xuất ảnh + ánh sáng (trên điện thoại nằm ở tab Xuất) ===== */}
      <aside aria-label="Xem trước và xuất ảnh" className="hidden min-h-0 flex-col border-r border-slate-200 bg-white lg:flex">
        {previewPanel}
      </aside>

      {/* ===== Khung 3D ===== */}
      <main
        className="relative min-h-[36dvh] flex-1 overflow-hidden bg-slate-100 lg:min-h-0"
        style={
          ready && bgTransparent
            ? {
                backgroundImage:
                  "linear-gradient(45deg,#e5e7eb 25%,transparent 25%,transparent 75%,#e5e7eb 75%),linear-gradient(45deg,#e5e7eb 25%,#fff 25%,#fff 75%,#e5e7eb 75%)",
                backgroundSize: "20px 20px",
                backgroundPosition: "0 0,10px 10px",
              }
            : ready
              ? { backgroundColor: bgHex }
              : undefined
        }
      >
        {/* ===== Nổi trên khung 3D (góc trên trái): đặt lại ===== */}
        <div className="absolute left-3 top-3 z-10 flex items-center gap-1 rounded-2xl border border-slate-200/80 bg-white/90 backdrop-blur p-1">
          <button type="button" disabled={!ready || !historyNav.undo} onClick={() => stepHistory(-1)} title="Hoàn tác (Ctrl+Z)" aria-label="Hoàn tác (Ctrl+Z)" className={iconBtn}>
            <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M19 12H5M11 6l-6 6 6 6" />
            </svg>
          </button>
          <button type="button" disabled={!ready || !historyNav.redo} onClick={() => stepHistory(1)} title="Làm lại (Ctrl+Y)" aria-label="Làm lại (Ctrl+Y)" className={iconBtn}>
            <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </button>
          <button type="button" disabled={!ready} onClick={() => setConfirmReset(true)} title="Đặt lại tất cả" aria-label="Đặt lại tất cả" className={iconBtn}>
            <RefreshIcon className="h-[18px] w-[18px]" />
          </button>
          <button
            type="button"
            disabled={!ready}
            aria-pressed={lite}
            onClick={() => changeLite(!lite)}
            title={lite ? "Chế độ nhẹ: đang bật" : "Chế độ nhẹ: đang tắt"}
            aria-label="Chế độ nhẹ"
            className={`${iconBtn} ${lite ? "!bg-black !text-white" : ""}`}
          >
            <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M13 2 4 14h7l-1 8 9-12h-7z" />
            </svg>
          </button>
        </div>

        {ready && showAxes && (
          <div className="absolute right-3 top-3 z-10 flex flex-col items-end gap-2">
            <AxisGizmo getViewer={getViewer} onPick={goAxis} />
            <div className="flex w-24 justify-center">
              <NavTools getViewer={getViewer} />
            </div>
          </div>
        )}

        {/* ===== Thước tiêu cự (kiểu vòng xoay ống kính), giữa phía dưới khung 3D ===== */}
        {ready && (
          <div className="pointer-events-none absolute inset-x-0 bottom-3 z-10 flex justify-center px-20">
            <LensRuler getViewer={getViewer} />
          </div>
        )}

        {/* ===== Thanh dọc bên trái: góc nhìn · tự xoay · đặt lại góc nhìn ===== */}
        <div
          role="toolbar"
          aria-label="Góc nhìn"
          aria-orientation="vertical"
          className="absolute left-3 top-1/2 z-10 flex -translate-y-1/2 flex-col items-stretch gap-0.5 rounded-2xl border border-slate-200/80 bg-white/90 p-1 backdrop-blur"
        >
          {VIEWS.map((v) => (
            <button
              key={v.id}
              type="button"
              disabled={!ready}
              onClick={() => goView(v.id)}
              className="h-8 w-[3.25rem] rounded-xl text-[11px] font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-950 active:bg-slate-900 active:text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              {v.label}
            </button>
          ))}
          <span className="mx-1.5 my-0.5 h-px bg-slate-200" aria-hidden="true" />
          <button
            type="button"
            disabled={!ready}
            onClick={toggleRotate}
            aria-pressed={autoRotate}
            title="Tự xoay"
            aria-label="Tự xoay"
            className={`grid h-8 w-[3.25rem] shrink-0 place-items-center rounded-xl text-slate-600 transition hover:bg-slate-100 hover:text-slate-950 disabled:cursor-not-allowed disabled:opacity-40 ${autoRotate ? "!bg-slate-900 !text-white" : ""}`}
          >
            <RotateIcon className="h-[18px] w-[18px]" />
          </button>
          <button type="button" disabled={!ready} onClick={resetView} title="Đặt lại góc nhìn" aria-label="Đặt lại góc nhìn" className="grid h-8 w-[3.25rem] shrink-0 place-items-center rounded-xl text-slate-600 transition hover:bg-slate-100 hover:text-slate-950 disabled:cursor-not-allowed disabled:opacity-40">
            <FocusIcon className="h-[18px] w-[18px]" />
          </button>
        </div>

        {/* canvas của viewer được gắn vào đây; React không đặt phần tử con vào div này */}
        <div ref={hostRef} className="absolute inset-0" />
        {snap && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={snap.url} alt="" aria-hidden="true" className={`pointer-events-none absolute inset-0 h-full w-full bg-white `} />
        )}
        {ready && hoverLabel && <LabelOutline getViewer={getViewer} getMeshes={getLabelMeshes} />}

        {(ready || snap) && frameSide > 0 && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center" aria-hidden="true">
            <div className="relative" style={{ width: frameSide, height: frameSide }}>
              <div className="absolute inset-0 border border-dashed border-white mix-blend-difference" />
            </div>
          </div>
        )}

        {ready && (
          <span className="pointer-events-none absolute bottom-2.5 right-3 select-none rounded-md bg-white/70 px-1.5 py-0.5 text-[11px] tabular-nums text-slate-500 backdrop-blur">
            {exportSize} × {exportSize}
          </span>
        )}

        {switching && <div className="fixed inset-0 z-50 cursor-progress" aria-hidden="true" />}

        {phase === "loading" && (
          <div className="pointer-events-none absolute inset-0 z-20 grid place-items-center p-6">
            <CubeLoader progress={progress} delayMs={switching ? 700 : 0} />
          </div>
        )}

        {phase === "error" && (
          <div className="absolute inset-0 grid place-items-center p-6">
            <div className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-sm">
              <p role="alert" className="text-sm leading-6 text-slate-700">
                {error}
              </p>
              {active && (
                <button type="button" onClick={() => void loadModel(active)} className={`${btnPrimary} mt-4`}>
                  <RefreshIcon className="h-4 w-4" />
                  Thử lại
                </button>
              )}
            </div>
          </div>
        )}

        {ready && hoverLabel && (
          <div className="pointer-events-none absolute bottom-3 left-1/2 z-20 -translate-x-1/2 rounded-full bg-slate-900/95 px-3.5 py-1.5 text-xs font-medium text-white shadow-lg">
            Nhãn · bấm để thay
          </div>
        )}

        {ready && notice && (
          <p role="status" className="absolute left-1/2 top-16 z-20 max-w-[90%] -translate-x-1/2 rounded-lg bg-slate-900 px-3 py-1.5 text-center text-xs text-white shadow-lg">
            {notice}
          </p>
        )}
      </main>

      {/* ===== Cột phải: bảng Properties kiểu Blender (thanh tab biểu tượng dọc + các panel gập được) ===== */}
      <section className="flex max-h-[44dvh] min-h-0 border-t border-slate-200 bg-white text-slate-900 lg:max-h-none lg:border-l lg:border-t-0">
        <nav aria-label="Nhóm chỉnh sửa" className="flex w-10 shrink-0 flex-col items-center gap-1 overflow-y-auto border-r border-slate-200 bg-white py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {tabs.map((t) => {
            const on = t.id === cur;
            return (
              <button
                key={t.id}
                type="button"
                title={t.label}
                aria-label={t.label}
                aria-current={on ? "page" : undefined}
                onClick={() => setTab(t.id)}
                className={`grid h-8 w-8 shrink-0 place-items-center rounded-md transition focus-visible:outline focus-visible:outline-1 focus-visible:outline-slate-900/60 ${
                  on ? "bg-black text-white" : "text-slate-500 hover:bg-slate-100 hover:text-slate-950"
                } ${t.id === "export" ? "lg:hidden" : ""}`}
              >
                {t.icon}
              </button>
            );
          })}
        </nav>

        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {ready && cur !== "export" && (
            <Outliner title={active?.name ?? "Chai"} nodes={outline} selKey={selKey} activeMat={activeMat} hidden={hidden} onSelect={selectNode} onToggle={toggleHidden} onRename={studioAdmin && adminLoaded ? renameNode : undefined} />
          )}
          <div className="min-h-0 flex-1 overflow-y-auto p-2.5 [scrollbar-color:#cbd5e1_transparent] [scrollbar-width:thin]">
          {cur !== "export" && (
            <div className="mb-2 flex h-8 items-center gap-2 rounded-lg bg-slate-100 px-2.5 text-[12px] text-slate-900">
              <span className="shrink-0 text-slate-500 [&>svg]:h-4 [&>svg]:w-4">{tabs.find((t) => t.id === cur)?.icon}</span>
              <span className="truncate font-medium">{tabs.find((t) => t.id === cur)?.label}</span>
              {cur === "model" && active?.name && <span className="truncate text-slate-400">/ {active.name}</span>}
            </div>
          )}

          {cur === "model" && (
            <BPanel title="Models">
              {([["Bottles", false], ["Cans", true]] as const).map(([label, isCan]) => (
                <BPanel key={label} title={label} nested>
                  <ul className="-mx-1 space-y-0.5" aria-label={label}>
                {STUDIO_MODELS.filter((m) => /\bcan\b|^lon\b/i.test(m.name) === isCan).map((m) => {
                  const on = m.id === modelId;
                  return (
                    <li key={m.id}>
                      <button
                        type="button"
                        aria-pressed={on}
                        disabled={busy}
                        onPointerEnter={() => prefetchModelAssets(m)}
                        onFocus={() => prefetchModelAssets(m)}
                        onClick={() => {
                          if (on && phase === "ready") return;
                          if (adminLoaded) snapshotAdmin(); // giữ các chỉnh đang làm để mở lại sau
                          void loadModel(m);
                        }}
                        className={`flex w-full items-center rounded-[5px] px-2 py-1.5 text-left transition disabled:cursor-wait ${on ? "bg-black text-white" : "text-slate-800 hover:bg-slate-100"}`}
                      >
                        <span className="min-w-0 truncate text-[12px]">{m.name}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
                </BPanel>
              ))}
              <BPanel title="Gian hàng 3D" nested>
                {[{ id: null, name: "Mở không gian gian hàng" }, ...STUDIO_BOOTHS].map((b) => (
                  <button key={b.id ?? "open"} type="button" onClick={() => setBooth((cur) => ({ open: true, id: cur?.id ?? b.id }))} className="flex w-full items-center rounded-[5px] px-2 py-1.5 text-left text-[12px] text-slate-800 transition hover:bg-slate-100">
                    {b.name}
                  </button>
                ))}
              </BPanel>
            </BPanel>
          )}

          {cur === "model" && studioAdmin && (
            <BPanel title="Nhập chai mới (Admin)">
              <input
                ref={adminFileInput}
                type="file"
                accept=".glb,.json,.svg"
                multiple
                className="sr-only"
                tabIndex={-1}
                onChange={(e) => {
                  const list = Array.from((e.target.files ?? []) as ArrayLike<File>);
                  e.target.value = "";
                  if (list.length) void importAdmin(list);
                }}
              />
              <p className="text-[11px] leading-4 text-slate-500">Mở tệp .glb thô, chọn vật liệu cho từng phần ở Object, chỉnh xong thì xuất gói để đưa lên web. Chọn kèm config.json (nếu có) để mở lại gói đã xuất.</p>
              <button type="button" disabled={adminBusy || busy} onClick={() => adminFileInput.current?.click()} className={B_BTN}>
                {adminInfo ? "Nhập tệp GLB khác" : "Chọn tệp .glb"}
              </button>
              {adminInfo && adminModel && (
                <>
                  {!adminLoaded && (
                    <button
                      type="button"
                      disabled={adminBusy || busy}
                      onClick={() => {
                        const a = adminRef.current;
                        if (a) void loadAdmin(a);
                      }}
                      className={B_BTN}
                    >
                      Mở lại bản đang chỉnh
                    </button>
                  )}
                  <BRow label="Tệp">
                    <span className="block truncate text-[11.5px] text-slate-700" title={adminInfo.fileName}>
                      {adminInfo.fileName} · {adminInfo.sizeMb.toFixed(1)} MB
                    </span>
                  </BRow>
                  <BRow label="Tên">
                    <input
                      aria-label="Tên hiển thị"
                      className={B_INPUT}
                      value={adminInfo.name}
                      maxLength={60}
                      onChange={(e) => {
                        if (adminRef.current) adminRef.current.name = e.target.value;
                        syncAdminInfo();
                      }}
                    />
                  </BRow>
                  <BRow label="Mã thư mục">
                    <input
                      aria-label="Mã thư mục"
                      className={B_INPUT}
                      value={adminInfo.slug}
                      maxLength={40}
                      onChange={(e) => {
                        if (adminRef.current) adminRef.current.slug = e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "");
                        syncAdminInfo();
                      }}
                      onBlur={() => {
                        if (adminRef.current) adminRef.current.slug = slugify(adminRef.current.slug);
                        syncAdminInfo();
                      }}
                    />
                  </BRow>
                  {STUDIO_MODELS.some((m) => m.id === adminInfo.slug) && <p className="text-[11px] leading-4 text-slate-500">Mã này đã có trong danh mục, gói xuất ra sẽ ghi đè chai cũ.</p>}
                  {adminLoaded && (
                    <>
                      {(["labelMesh", "capMesh"] as const).map((k) => {
                        const names = outlineNames(outline);
                        const cur2 = adminInfo[k];
                        return (
                          <BRow key={k} label={k === "labelMesh" ? "Mesh nhãn" : "Mesh nắp"}>
                            <select
                              aria-label={k === "labelMesh" ? "Mesh nhãn" : "Mesh nắp"}
                              className={B_INPUT}
                              value={cur2}
                              disabled={adminBusy || busy}
                              onChange={(e) => void commitAdmin({ [k]: e.target.value })}
                            >
                              <option value="">(không có)</option>
                              {cur2 && !names.includes(cur2) && <option value={cur2}>{cur2}</option>}
                              {names.map((n) => (
                                <option key={n} value={n}>
                                  {prettyName(n) === n ? n : `${prettyName(n)} (${n})`}
                                </option>
                              ))}
                            </select>
                          </BRow>
                        );
                      })}
                      <BRow label="Khung UV">
                        <div className="flex items-center gap-1.5">
                          <input
                            ref={uvFileInput}
                            type="file"
                            accept=".svg,image/svg+xml"
                            className="sr-only"
                            tabIndex={-1}
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              e.target.value = "";
                              if (f) void setAdminUv(f);
                            }}
                          />
                          <button type="button" onClick={() => uvFileInput.current?.click()} className={B_BTN}>
                            {adminInfo.uv ? "Đổi SVG" : "Chọn SVG"}
                          </button>
                          {adminInfo.uv && (
                            <button type="button" onClick={() => void setAdminUv(null)} className={B_BTN}>
                              Bỏ
                            </button>
                          )}
                        </div>
                      </BRow>
                      <p className="text-[11px] leading-4 text-slate-500">Khung UV (SVG) sẽ nằm trong gói zip (uv.svg) và hiện đè lên khung UV editor cho mọi người dùng chai này.</p>
                      <p className="text-[11px] leading-4 text-slate-500">Muốn có bảng Thân (Body) hoặc Nước (Water): chọn phần đó trong Object, mở tab Vật liệu rồi chọn &quot;Vật liệu&quot; là Nhựa / Kính / Nước.</p>
                      {adminInfo.sizeMb > 25 && <p className="text-[11px] leading-4 text-slate-500">Tệp nặng hơn 25 MB: web sẽ tải chậm. Nên giảm kích thước ảnh nhúng hoặc số mặt.</p>}
                      <button type="button" disabled={adminBusy || busy} onClick={() => void exportAdmin()} className="inline-flex h-7 w-full items-center justify-center rounded-[5px] bg-black px-2 text-[12px] font-medium text-white transition hover:bg-slate-800 focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:cursor-not-allowed disabled:opacity-40">
                        {adminBusy ? "Đang xử lý..." : "Xuất gói chai (.zip)"}
                      </button>
                    </>
                  )}
                </>
              )}
            </BPanel>
          )}

          {ready && cur === "export" && <div className="-m-2.5 h-[44dvh] bg-white text-slate-900 lg:hidden">{previewPanel}</div>}


          {ready && cur === "material" && (
            <>
            <MaterialInspector
              hasSelection={selKey !== null}
              matIds={selMatIds}
              matNames={matNames}
              activeId={activeMat}
              onPick={chooseMat}
              tune={tunes.find((t) => t.id === activeMat) ?? null}
              plain={plainInfo}
              onTuneParam={changeTuneParam}
              onTuneOver={changeTuneOver}
              onTuneKind={changeTuneKind}
              onTunePreset={changeTunePreset}
              onTuneReset={resetTuneOne}
              onPlainParam={changePlain}
              onPlainReset={resetPlainOne}
              onAlign={activeMat !== null && labelMatIds.includes(activeMat) ? openLabelDialog : undefined}
              adminKind={adminLoaded && activeMat !== null ? { value: tunes.find((t) => t.id === activeMat)?.kind ?? "none", onChange: (k) => pickAdminMaterial(activeMat, k) } : undefined}
            />
            {selIsLabel && (
              <>
                <input
                  ref={imageInput}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  tabIndex={-1}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (f) void loadImage(f);
                  }}
                />
                <BPanel title="Image">
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setImageDrag(true);
                    }}
                    onDragLeave={() => setImageDrag(false)}
                    onDrop={onImageDrop}
                    className={`flex flex-col items-center gap-2 rounded-[5px] border border-dashed px-2 py-3 text-center transition ${imageDrag ? "border-slate-900 bg-slate-100" : "border-slate-300 bg-slate-50"}`}
                  >
                    <ImageIcon className="h-5 w-5 text-slate-400" />
                    <p className="text-[11px] text-slate-500">Drop an image here</p>
                    <button type="button" disabled={imageBusy} onClick={() => imageInput.current?.click()} className={`${B_BTN} ${B_BTN_DARK}`}>
                      {imageBusy ? "Processing…" : labelOn ? "Replace image" : "Upload image"}
                    </button>
                  </div>
                  {labelOn && (
                    <>
                      <button type="button" onClick={openLabelDialog} className={B_BTN}>
                        UV editor
                      </button>
                      <BSlider label="Rotate" value={adjust.rotate} min={-180} max={180} step={1} display={`${adjust.rotate}°`} onChange={(rotate) => changeAdjust({ rotate })} />
                      <BCheck label="Flip horizontally" checked={adjust.flip} onChange={(flip) => changeAdjust({ flip })} />
                      <button type="button" onClick={restoreLabel} className={B_BTN}>
                        Restore original label
                      </button>
                    </>
                  )}
                </BPanel>
              </>
            )}

            {(selTune || selIsCap) && presetsBlock}
            </>
          )}

          </div>
        </div>
      </section>

      {labelDialog && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-[2px] sm:items-center sm:p-6"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeLabelDialog();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="UV editor"
            className="fade-up flex h-[95dvh] w-full max-w-6xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:h-[min(94dvh,920px)] sm:rounded-3xl"
          >
            <div className="flex items-center justify-between px-4 py-2 sm:px-5">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-slate-950">UV editor</h2>
                {active?.uv && (
                  <button type="button" aria-pressed={uvShow} onClick={() => setUvShow(!uvShow)} className={`${btn} ${uvShow ? "" : "opacity-60"}`} title="Hiện / ẩn khung UV để canh nhãn">
                    Khung UV: {uvShow ? "Bật" : "Tắt"}
                  </button>
                )}
              </div>
              <button type="button" onClick={closeLabelDialog} aria-label="Đóng" className="grid h-9 w-9 place-items-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-900">
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>
            <input
              ref={dialogInput}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              tabIndex={-1}
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) void pickForDialog(f);
              }}
            />
            <div className="min-h-0 flex-1 bg-slate-100 p-2 sm:p-3">
              {pending ? (
                <LabelPlacer
                  aspect={dialogAspect}
                  src={pending.url}
                  imgW={pending.canvas.width}
                  imgH={pending.canvas.height}
                  rect={placement}
                  onChange={setPlacement}
                  uv={uvShow ? (active?.uv ?? null) : null}
                />
              ) : (
                <div
                  role="button"
                  tabIndex={0}
                  aria-label="Chọn hoặc thả ảnh"
                  onClick={() => dialogInput.current?.click()}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      dialogInput.current?.click();
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDialogDrag(true);
                  }}
                  onDragLeave={() => setDialogDrag(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDialogDrag(false);
                    const f = e.dataTransfer.files[0];
                    if (f) void pickForDialog(f);
                  }}
                  className={`relative grid h-full w-full cursor-pointer place-items-center overflow-hidden rounded-2xl border-2 border-dashed bg-white transition ${
                    dialogDrag ? "border-blue-500 bg-blue-50" : "border-slate-300 hover:border-slate-500"
                  }`}
                >
                  {uvShow && active?.uv && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={active.uv} alt="" draggable={false} className="pointer-events-none absolute inset-2 h-[calc(100%-1rem)] w-[calc(100%-1rem)] object-contain" />
                  )}
                  <div className="relative text-center">
                    <p className="text-5xl font-light leading-none text-slate-400">+</p>
                    <p className="mt-3 text-sm font-semibold text-slate-800">{imageBusy ? "Đang xử lý…" : "Chọn hoặc thả ảnh"}</p>
                  </div>
                </div>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 sm:px-5">
              <div className="flex gap-2">
                {pending && (
                  <button type="button" onClick={() => dialogInput.current?.click()} className={btn}>
                    Đổi ảnh
                  </button>
                )}
                <button
                  type="button"
                  disabled={!labelOn}
                  onClick={() => {
                    restoreLabel();
                    closeLabelDialog();
                    say("Đã khôi phục nhãn gốc.");
                  }}
                  className={btn}
                >
                  Nhãn gốc
                </button>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={closeLabelDialog} className={btn}>
                  Hủy
                </button>
                <button type="button" disabled={!pending || imageBusy} onClick={confirmLabelDialog} className={btnPrimary}>
                  Xác nhận
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {confirmReset && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setConfirmReset(false);
          }}
        >
          <div role="alertdialog" aria-modal="true" aria-labelledby="reset-all-title" aria-describedby="reset-all-desc" className="fade-up w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl">
            <h2 id="reset-all-title" className="text-base font-semibold text-slate-950">
              Đặt lại tất cả?
            </h2>
            <p id="reset-all-desc" className="mt-1.5 text-sm leading-5 text-slate-600">
              Toàn bộ chỉnh sửa trên chai (màu, vật liệu, nhãn, nắp, các phần đã ẩn…) sẽ quay về mặc định. Bạn chắc chắn muốn tiếp tục?
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" autoFocus onClick={() => setConfirmReset(false)} className={btn}>
                Hủy
              </button>
              <button type="button" onClick={resetAll} className={btnPrimary}>
                Đặt lại
              </button>
            </div>
          </div>
        </div>
      )}

      {booth && <BoothStudio active={booth.open} initialId={booth.id} onExit={() => setBooth({ ...booth, open: false })} />}

      <style>{`@keyframes studio-slide{0%{transform:translateX(-100%)}100%{transform:translateX(300%)}}`}</style>
    </div>
  );
}
