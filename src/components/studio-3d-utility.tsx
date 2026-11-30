"use client";

import { useCallback, useEffect, useRef, useState, type DragEvent, type ReactNode } from "react";
import {
  DEFAULT_ADJUST,
  EXPORT_SAMPLES,
  EXPORT_SIZES,
  adjustImage,
  applyWater,
  collectParts,
  densityFactor,
  disposeModel,
  exportFileName,
  findPartIds,
  flyTo,
  friendlyLoadError,
  loadViewer,
  maxRenderSize,
  prepareImage,
  readPose,
  renderToBlob,
  replaceImage,
  resetAllParts,
  restoreImage,
  setPartColor,
  viewPose,
  webglAvailable,
  type Col,
  type ImageAdjust,
  type PartStore,
  type ViewName,
  type Viewer,
  type WaterParams,
} from "@/lib/studio-3d";
import {
  KIND_LABEL,
  TONE_LABEL,
  TUNE_FIELDS,
  TUNE_PRESETS,
  applyLight,
  applyTune,
  applyTunePreset,
  buildTunes,
  resetTune,
  setTuneKind,
  setTuneParam,
  setWaterQuick,
  tuneInfo,
  type LightState,
  type ToneName,
  type TuneEntry,
  type TuneInfo,
  type TuneKind,
} from "@/lib/studio-3d-materials";
import { STUDIO_BRAND, STUDIO_MODELS, type StudioModel } from "@/lib/studio-3d-catalog";
import { validateImageFile } from "@/utils/image";
import {
  ChevronDownIcon,
  CopyImageIcon,
  CubeIcon,
  DownloadIcon,
  ImageIcon,
  RefreshIcon,
} from "@/components/utilities/tool-icons";

/* ---------- giao diện nhỏ dùng lại ---------- */

const btn =
  "inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-800 transition hover:border-slate-900 disabled:cursor-not-allowed disabled:opacity-50";
const btnPrimary =
  "inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-black px-4 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:bg-slate-300";
const chip =
  "inline-flex h-9 items-center justify-center rounded-full border px-3 text-xs font-medium backdrop-blur transition";

const WATER_COLORS = [
  { name: "Nước lọc", hex: "#bfe6ff" },
  { name: "Nước cam", hex: "#ff9f1c" },
  { name: "Chanh", hex: "#e8f26a" },
  { name: "Dưa hấu", hex: "#ff5a6e" },
  { name: "Nho", hex: "#7b3fa0" },
  { name: "Trà đào", hex: "#f4a261" },
  { name: "Trà đen", hex: "#b5651d" },
  { name: "Cà phê", hex: "#4b2e1e" },
  { name: "Bạc hà", hex: "#6fe0b1" },
  { name: "Việt quất", hex: "#3b5bdb" },
];

const BG_COLORS = ["#e9e9ec", "#ffffff", "#f5efe6", "#dfe9f3", "#fde7e0", "#1f2937"];

const CAP_COLORS = [
  { name: "Đen", hex: "#111827" },
  { name: "Trắng", hex: "#f8fafc" },
  { name: "Bạc", hex: "#cbd5e1" },
  { name: "Đỏ", hex: "#dc2626" },
  { name: "Cam", hex: "#f97316" },
  { name: "Vàng", hex: "#facc15" },
  { name: "Xanh lá", hex: "#16a34a" },
  { name: "Xanh dương", hex: "#2563eb" },
  { name: "Hồng", hex: "#ec4899" },
];

const VIEWS: { id: ViewName; label: string }[] = [
  { id: "front", label: "Trước" },
  { id: "angle", label: "Nghiêng" },
  { id: "back", label: "Sau" },
  { id: "top", label: "Trên" },
];

function Section({
  title,
  defaultOpen = true,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="border-b border-slate-100">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
      >
        <span className="text-[13px] font-semibold text-slate-900">{title}</span>
        <ChevronDownIcon className={`h-4 w-4 text-slate-400 transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div className="space-y-3.5 px-4 pb-4">{children}</div>}
    </section>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  display,
  onChange,
  disabled,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (v: number) => void;
  disabled?: boolean;
}) {
  return (
    <label className="block">
      <span className="flex items-center justify-between gap-3 text-xs font-medium text-slate-600">
        <span>{label}</span>
        <span className="tabular-nums text-slate-400">{display}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1 h-1.5 w-full cursor-pointer accent-black disabled:cursor-not-allowed disabled:opacity-40"
      />
    </label>
  );
}

function Swatch({
  color,
  label,
  active,
  onClick,
}: {
  color: string;
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      onClick={onClick}
      className={`h-7 w-7 rounded-full border-2 transition hover:scale-110 ${
        active ? "border-black ring-2 ring-black/20" : "border-white shadow-[0_0_0_1px_rgb(203_213_225)]"
      }`}
      style={{ background: color }}
    />
  );
}

function ColorPick({ value, onChange, label }: { value: string; onChange: (hex: string) => void; label: string }) {
  return (
    <label
      title={label}
      className="relative grid h-7 w-7 cursor-pointer place-items-center overflow-hidden rounded-full border border-slate-300 bg-[conic-gradient(red,yellow,lime,aqua,blue,magenta,red)]"
    >
      <span className="sr-only">{label}</span>
      <input
        type="color"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
    </label>
  );
}

/** Nhóm nút chọn một trong vài giá trị (thay cho các bộ radio lặp lại). */
function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; disabled?: boolean; title?: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="grid rounded-lg bg-slate-100 p-0.5"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          disabled={o.disabled}
          title={o.title}
          onClick={() => onChange(o.value)}
          className={`rounded-md px-1.5 py-1.5 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${
            value === o.value ? "bg-white text-slate-950 shadow-sm" : "text-slate-500 hover:text-slate-900"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function PanelLabel({ children }: { children: ReactNode }) {
  return <p className="mb-1.5 text-xs font-medium text-slate-600">{children}</p>;
}

/* ---------- bảng chỉnh sâu một vật liệu (nước / nhựa / thủy tinh) ---------- */

const fmt = (v: number, step: number) => v.toFixed(step < 0.01 ? 3 : step < 0.1 ? 2 : 1);

function TunePanel({
  info,
  onParam,
  onKind,
  onPreset,
  onReset,
}: {
  info: TuneInfo;
  onParam: (id: number, k: string, v: number | string | boolean) => void;
  onKind: (id: number, kind: TuneKind) => void;
  onPreset: (id: number, index: number) => void;
  onReset: (id: number) => void;
}) {
  const fields = TUNE_FIELDS[info.kind].filter((f) => !f.when || f.when(info.params));
  const groups = [...new Set(fields.map((f) => f.group))];
  const presets = TUNE_PRESETS[info.kind];
  return (
    <div className="space-y-3.5 rounded-2xl border border-slate-200 bg-slate-50/60 p-3.5">
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-sm font-semibold text-slate-900">{info.name}</p>
        <span className="shrink-0 rounded-full bg-slate-900 px-2.5 py-0.5 text-[11px] font-medium text-white">{KIND_LABEL[info.kind]}</span>
      </div>

      {info.canSwitch && (
        <div role="radiogroup" aria-label="Chất liệu" className="grid grid-cols-2 rounded-xl bg-slate-200/70 p-1">
          {(["plastic", "glass"] as const).map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={info.kind === k}
              onClick={() => onKind(info.id, k)}
              className={`rounded-lg px-2 py-1.5 text-xs font-medium transition ${
                info.kind === k ? "bg-white text-slate-950 shadow-sm" : "text-slate-500 hover:text-slate-900"
              }`}
            >
              {KIND_LABEL[k]}
            </button>
          ))}
        </div>
      )}

      <select
        aria-label="Chọn mẫu nhanh"
        value=""
        onChange={(e) => {
          if (e.target.value !== "") onPreset(info.id, Number(e.target.value));
        }}
        className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800"
      >
        <option value="">Chọn mẫu nhanh…</option>
        {presets.map((pr, i) => (
          <option key={pr.name} value={i}>
            {pr.name}
          </option>
        ))}
      </select>

      {groups.map((g) => (
        <div key={g} className="space-y-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{g}</p>
          {fields
            .filter((f) => f.group === g)
            .map((f) => {
              if (f.type === "color") {
                const raw = typeof info.params[f.k] === "string" ? (info.params[f.k] as string) : "";
                const isAuto = !!f.auto && raw === "";
                const fallback = typeof info.params.color === "string" ? (info.params.color as string) : "#ffffff";
                const hex = raw || fallback;
                return (
                  <div key={f.k} className="flex items-center justify-between gap-3 text-xs font-medium text-slate-600">
                    <span>{f.label}</span>
                    <div className="flex shrink-0 items-center gap-2">
                      {f.auto && (
                        <button
                          type="button"
                          onClick={() => onParam(info.id, f.k, isAuto ? hex : "")}
                          className="rounded-full border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-slate-900"
                        >
                          {isAuto ? "Tự động · chọn màu riêng" : "Về tự động"}
                        </button>
                      )}
                      {!isAuto && (
                        <label
                          title={f.label}
                          style={{ backgroundColor: hex }}
                          className="relative block h-8 w-8 cursor-pointer overflow-hidden rounded-full border border-slate-300 shadow-inner"
                        >
                          <span className="sr-only">{f.label}</span>
                          <input
                            type="color"
                            value={hex}
                            onChange={(e) => onParam(info.id, f.k, e.target.value)}
                            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                          />
                        </label>
                      )}
                    </div>
                  </div>
                );
              }
              if (f.type === "check") {
                return (
                  <label key={f.k} className="flex items-center gap-2.5 text-xs font-medium text-slate-600">
                    <input
                      type="checkbox"
                      checked={!!info.params[f.k]}
                      onChange={(e) => onParam(info.id, f.k, e.target.checked)}
                      className="h-4 w-4 accent-black"
                    />
                    {f.label}
                  </label>
                );
              }
              const step = f.step ?? 0.01;
              const val = typeof info.params[f.k] === "number" ? (info.params[f.k] as number) : (f.min ?? 0);
              return (
                <Slider
                  key={f.k}
                  label={f.label}
                  value={val}
                  min={f.min ?? 0}
                  max={f.max ?? 1}
                  step={step}
                  display={fmt(val, step)}
                  onChange={(v) => onParam(info.id, f.k, v)}
                />
              );
            })}
        </div>
      ))}

      <button type="button" onClick={() => onReset(info.id)} className={`${btn} h-9 w-full text-xs`}>
        Đặt lại vật liệu này
      </button>
    </div>
  );
}

/* ---------- thành phần chính ---------- */

type Phase = "loading" | "ready" | "error";

const DEFAULT_WATER: WaterParams = { tint: 0.35, turbidity: 0 };

function waterParamsFrom(cfg: Record<string, unknown>): WaterParams {
  const mats = Array.isArray(cfg.materials) ? (cfg.materials as { kind?: string; params?: Record<string, unknown> }[]) : [];
  const p = mats.find((m) => m.kind === "water")?.params;
  const n = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);
  return p ? { tint: n(p.tint, DEFAULT_WATER.tint), turbidity: n(p.turbidity, DEFAULT_WATER.turbidity) } : DEFAULT_WATER;
}

export function Studio3DUtility() {
  const hostRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<Viewer | null>(null);
  const storeRef = useRef<PartStore | null>(null);
  const bgColorRef = useRef<Col | null>(null);
  const poseRef = useRef<ReturnType<typeof readPose> | null>(null);
  const stopFlyRef = useRef<(() => void) | null>(null);
  const tokenRef = useRef(0);
  const waterParamsRef = useRef<WaterParams>(DEFAULT_WATER);
  const tunesRef = useRef<TuneEntry[]>([]);
  const customHdriRef = useRef<{ url: string; type: "exr" | "hdr"; name: string } | null>(null);
  const hdriInput = useRef<HTMLInputElement>(null);
  const lastModelIdRef = useRef<string | null>(null);
  const capKeepRef = useRef<string | null>(null); // màu nắp người dùng đã chọn (giữ khi nạp lại)
  const waterKeepRef = useRef<{ touched: boolean; density: number }>({ touched: false, density: 0.5 });
  const lightRef = useRef<LightState | null>(null); // null = người dùng chưa đổi
  const lightBaseRef = useRef<LightState>({ gain: 1, rotate: 0, tone: "Neutral" });
  const labelIdsRef = useRef<number[]>([]);
  const capIdsRef = useRef<number[]>([]);
  const labelCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageInput = useRef<HTMLInputElement>(null);

  const [modelId, setModelId] = useState<string>(STUDIO_MODELS[0]?.id ?? "");
  const [phase, setPhase] = useState<Phase>("loading");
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

  const [labelOn, setLabelOn] = useState(false);
  const [adjust, setAdjust] = useState<ImageAdjust>(DEFAULT_ADJUST);
  const [imageBusy, setImageBusy] = useState(false);
  const [imageDrag, setImageDrag] = useState(false);

  const [bgHex, setBgHex] = useState(BG_COLORS[0] ?? "#e9e9ec");
  const [bgTransparent, setBgTransparent] = useState(false);
  const [exposure, setExposure] = useState(1);
  const [autoRotate, setAutoRotate] = useState(false);
  const [lite, setLite] = useState(false);
  const [frameScale, setFrameScale] = useState(0.8); // cạnh khung vuông / cạnh ngắn của khung nhìn
  const [stageSize, setStageSize] = useState({ w: 0, h: 0 });

  const [exportSize, setExportSize] = useState<number>(2048);
  const [exportSamples, setExportSamples] = useState<number>(8);
  const [exportTransparent, setExportTransparent] = useState(false);
  const [exporting, setExporting] = useState<"save" | "copy" | null>(null);
  const [sizeLimit, setSizeLimit] = useState(Infinity);

  // Giá trị mới nhất cho các hàm async (tránh đóng băng state cũ).
  const settings = useRef({ bgHex, bgTransparent, exposure, autoRotate, adjust, lite });
  useEffect(() => {
    settings.current = { bgHex, bgTransparent, exposure, autoRotate, adjust, lite };
  }, [bgHex, bgTransparent, exposure, autoRotate, adjust, lite]);

  // Theo dõi kích thước khung nhìn để vẽ khung vuông ở giữa.
  useEffect(() => {
    const el = stageRef.current;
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
  }, []);

  /* ----- nạp một loại chai trong danh mục ----- */

  const loadModel = useCallback(
    async (model: StudioModel) => {
      const token = ++tokenRef.current;
      setModelId(model.id);
      setError(null);
      setPhase("loading");
      // nạp lại cùng một mẫu (ví dụ đổi HDRI): giữ các chỉnh vật liệu, màu nước, màu nắp đã làm
      const same = lastModelIdRef.current === model.id;
      const keepTunes = same
        ? tunesRef.current.map((e) => ({ id: e.id, baseKind: e.baseKind, kind: e.kind, params: { ...e.params }, df: e.densityFactor }))
        : [];
      const keepCap = same ? capKeepRef.current : null;
      const keepWater = same ? { ...waterKeepRef.current } : { touched: false, density: 0.5 };
      if (!same) {
        capKeepRef.current = null;
        waterKeepRef.current = { touched: false, density: 0.5 };
      }
      teardown();
      try {
        if (!webglAvailable()) {
          throw new Error("no_webgl");
        }
        const mount = await loadViewer();
        const host = hostRef.current;
        if (!host || token !== tokenRef.current) return;

        let cfg: Record<string, unknown> = {};
        try {
          const r = await fetch(model.config);
          if (r.ok) cfg = (await r.json()) as Record<string, unknown>;
        } catch {
          /* thiếu config.json: dùng mặc định */
        }
        waterParamsRef.current = waterParamsFrom(cfg);
        const sceneCfg = (cfg.scene ?? {}) as Record<string, unknown>;

        const hdri = customHdriRef.current ?? model.hdri;
        const v = await mount(host, {
          glb: model.glb,
          hdri: hdri?.url,
          hdriType: hdri?.type,
          config: {
            ...cfg,
            scene: {
              ...sceneCfg,
              env: hdri ? "hdri" : "product",
              tone: sceneCfg.tone ?? "Neutral",
              bgMode: "color",
              bg: BG_COLORS[0] ?? "#e9e9ec",
              hdriBg: false,
              autoRotate: false,
              exposure: 1,
            },
          },
        });
        if (token !== tokenRef.current) {
          disposeModel(v, null);
          return;
        }
        viewerRef.current = v;
        bgColorRef.current = v.scene.background;
        poseRef.current = readPose(v);
        setSizeLimit(maxRenderSize(v));

        const { store } = collectParts(v.root);
        storeRef.current = store;
        tunesRef.current = buildTunes(v, store, cfg);
        for (const k of keepTunes) {
          const e = tunesRef.current.find((t) => t.id === k.id && t.baseKind === k.baseKind);
          if (!e) continue;
          e.kind = k.kind;
          e.params = k.params;
          e.densityFactor = k.df;
          applyTune(e);
        }
        setTunes(tunesRef.current.map(tuneInfo));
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
        if (keepWater.touched) {
          setWaterDensity(keepWater.density);
          setWaterTouched(true);
        }
        if (keepCap) {
          for (const id of capIdsRef.current) setPartColor(store, id, keepCap);
          setCapHex(keepCap);
          setCapTouched(true);
        }
        lastModelIdRef.current = model.id;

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
    [applyBackground, teardown],
  );

  useEffect(() => {
    const first = STUDIO_MODELS[0];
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

  /* ----- màu nước ----- */

  const changeWater = (hex: string, density: number) => {
    setWaterHex(hex);
    setWaterDensity(density);
    setWaterTouched(true);
    waterKeepRef.current = { touched: true, density };
    const water = tunesRef.current.find((t) => t.kind === "water");
    if (water) {
      // đi qua bảng chỉnh sâu để màu nhanh và các thông số tinh chỉnh luôn khớp nhau
      setWaterQuick(water, hex, densityFactor(density));
      setTunes(tunesRef.current.map(tuneInfo));
    } else if (storeRef.current) {
      applyWater(storeRef.current, hex, density, waterParamsRef.current);
    }
  };

  /* ----- chỉnh sâu vật liệu ----- */

  const withTune = (id: number, fn: (e: TuneEntry) => void) => {
    const e = tunesRef.current.find((t) => t.id === id);
    if (!e) return;
    fn(e);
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

  /* ----- màu nắp ----- */

  const changeCap = (hex: string) => {
    setCapHex(hex);
    setCapTouched(true);
    capKeepRef.current = hex;
    const store = storeRef.current;
    if (store) for (const id of capIdsRef.current) setPartColor(store, id, hex);
  };

  /* ----- nhãn ----- */

  const loadImage = async (file: File) => {
    const v = viewerRef.current;
    const store = storeRef.current;
    if (!v || !store || !labelIdsRef.current.length) return;
    const problem = validateImageFile(file);
    if (problem) {
      say(problem.replace("chỉ nhận ảnh JPG, PNG hoặc WebP", "chỉ nhận ảnh PNG hoặc JPG"));
      return;
    }
    setImageBusy(true);
    try {
      const canvas = await prepareImage(file);
      let ok = false;
      for (const id of labelIdsRef.current) {
        if (replaceImage(v, store, id, canvas)) {
          adjustImage(store, id, adjust);
          ok = true;
        }
      }
      if (!ok) {
        say("Chưa thay được ảnh cho nhãn này.");
        return;
      }
      labelCanvasRef.current = canvas;
      setLabelOn(true);
    } catch (e) {
      say(e instanceof Error ? e.message : "Không thể dùng ảnh này.");
    } finally {
      setImageBusy(false);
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
    const model = STUDIO_MODELS.find((m) => m.id === modelId);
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

  const resetAll = () => {
    const v = viewerRef.current;
    const store = storeRef.current;
    if (!v || !store) return;
    resetAllParts(store);
    for (const e of tunesRef.current) resetTune(e);
    setTunes(tunesRef.current.map(tuneInfo));
    labelCanvasRef.current = null;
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
    waterKeepRef.current = { touched: false, density: 0.5 };
    const defaultBg = BG_COLORS[0] ?? "#e9e9ec";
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

  /* ----- xuất ảnh ----- */

  const doExport = async (mode: "save" | "copy") => {
    const v = viewerRef.current;
    const host = hostRef.current;
    const col = bgColorRef.current;
    if (!v || !host || !col) return;
    setExporting(mode);
    try {
      // Cho trình duyệt kịp vẽ trạng thái "đang xuất" trước khi tác vụ nặng bắt đầu.
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      const side = Math.round(Math.min(host.clientWidth, host.clientHeight) * frameScale);
      const blob = await renderToBlob(v, host, exportSize, exportTransparent || bgTransparent, col, !bgTransparent, exportSamples, side);
      if (mode === "copy") {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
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
      setExporting(null);
    }
  };

  /* ---------- giao diện ---------- */

  const ready = phase === "ready";
  const active = STUDIO_MODELS.find((m) => m.id === modelId);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
      {/* ===== Khung 3D (bên trái) ===== */}
      <div className="min-w-0">
        <div
          ref={stageRef}
          className="relative h-[62vh] min-h-[380px] overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 lg:h-[calc(100vh-11rem)] lg:min-h-[560px]"
          style={
            ready && bgTransparent
              ? {
                  backgroundImage:
                    "linear-gradient(45deg,#e5e7eb 25%,transparent 25%,transparent 75%,#e5e7eb 75%),linear-gradient(45deg,#e5e7eb 25%,#fff 25%,#fff 75%,#e5e7eb 75%)",
                  backgroundSize: "20px 20px",
                  backgroundPosition: "0 0,10px 10px",
                }
              : undefined
          }
        >
          {/* canvas của viewer được gắn vào đây; React không đặt phần tử con vào div này */}
          <div ref={hostRef} className="absolute inset-0" />

          {/* Khung vuông nét đứt: chính là vùng sẽ được xuất thành ảnh */}
          {ready && frameSide > 0 && (
            <div className="pointer-events-none absolute inset-0 grid place-items-center" aria-hidden="true">
              <div className="relative" style={{ width: frameSide, height: frameSide }}>
                <div className="absolute inset-0 border border-dashed border-white mix-blend-difference" />
                <span className="absolute -top-5 left-0 select-none text-[11px] font-medium tabular-nums text-slate-500">
                  Vùng xuất ảnh {exportSize} × {exportSize} px
                </span>
              </div>
            </div>
          )}

          {phase === "loading" && (
            <div className="absolute inset-0 grid place-items-center bg-white/70 backdrop-blur-sm" role="status" aria-live="polite">
              <div className="w-64 text-center">
                <p className="text-sm font-medium text-slate-700">Đang tải {active?.name.toLowerCase() ?? "mẫu chai"}…</p>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-200">
                  <div className="h-full w-1/3 animate-[studio-slide_1.1s_ease-in-out_infinite] rounded-full bg-black" />
                </div>
              </div>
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

          {ready && (
            <>
              <div className="absolute left-3 top-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={toggleRotate}
                  aria-pressed={autoRotate}
                  className={`${chip} ${autoRotate ? "border-black bg-black text-white" : "border-slate-200 bg-white/85 text-slate-800 hover:border-slate-900"}`}
                >
                  Tự xoay
                </button>
                <button type="button" onClick={resetView} className={`${chip} border-slate-200 bg-white/85 text-slate-800 hover:border-slate-900`}>
                  Đặt lại góc nhìn
                </button>
              </div>

              <div className="absolute inset-x-0 bottom-3 flex flex-col items-center gap-2 px-3">
                {notice && (
                  <p role="status" className="max-w-full rounded-lg bg-slate-900 px-3 py-1.5 text-center text-xs text-white">
                    {notice}
                  </p>
                )}
                <div className="flex gap-1 rounded-full bg-white/85 p-1 shadow-sm backdrop-blur" role="group" aria-label="Góc nhìn nhanh">
                  {VIEWS.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => goView(v.id)}
                      className="rounded-full px-3.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-900 hover:text-white"
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* ===== Bảng điều chỉnh (bên phải) ===== */}
      <aside className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white lg:h-[calc(100vh-11rem)] lg:min-h-[560px]">
        {/* Đầu bảng: chọn loại chai + đặt lại */}
        <div className="border-b border-slate-100 p-4">
          <div className="mb-2.5 flex items-center justify-between gap-3">
            <p className="text-[13px] font-semibold text-slate-900">Loại chai</p>
            <button
              type="button"
              onClick={resetAll}
              disabled={!ready}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition hover:text-slate-950 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <RefreshIcon className="h-3.5 w-3.5" />
              Đặt lại tất cả
            </button>
          </div>
          <ul className="grid grid-cols-2 gap-2" aria-label="Danh sách loại chai">
            {STUDIO_MODELS.map((m) => {
              const on = m.id === modelId;
              return (
                <li key={m.id}>
                  <button
                    type="button"
                    aria-pressed={on}
                    title={m.description}
                    disabled={phase === "loading"}
                    onClick={() => (on && ready ? undefined : void loadModel(m))}
                    className={`flex w-full items-center gap-2.5 rounded-xl border bg-white p-2 text-left transition disabled:cursor-wait ${
                      on ? "border-slate-900 ring-1 ring-slate-900" : "border-slate-200 hover:border-slate-900"
                    }`}
                  >
                    {m.thumb ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={m.thumb} alt="" className="h-9 w-9 shrink-0 rounded-lg bg-slate-100 object-cover" />
                    ) : (
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-slate-950 text-white">
                        <CubeIcon className="h-4 w-4" />
                      </span>
                    )}
                    <span className="min-w-0 truncate text-xs font-semibold text-slate-950">{m.name}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Thân bảng: cuộn được */}
        <div className="min-h-0 flex-1 lg:overflow-y-auto">
          {!ready ? (
            <div className="p-5 text-sm leading-6 text-slate-500">
              <p className="font-semibold text-slate-900">{STUDIO_BRAND.title}</p>
              <p className="mt-1">{STUDIO_BRAND.tagline}</p>
            </div>
          ) : (
            <>
              {(hasWater || hasCap) && (
                <Section title="Màu sắc">
                  {hasWater && (
                    <div>
                      <PanelLabel>Màu nước</PanelLabel>
                      <div className="flex flex-wrap items-center gap-2">
                        {WATER_COLORS.map((c) => (
                          <Swatch key={c.hex} color={c.hex} label={c.name} active={waterTouched && waterHex.toLowerCase() === c.hex} onClick={() => changeWater(c.hex, waterDensity)} />
                        ))}
                        <ColorPick value={waterHex} label="Chọn màu tự do" onChange={(hex) => changeWater(hex, waterDensity)} />
                      </div>
                      <div className="mt-3">
                        <Slider
                          label="Độ đậm của nước"
                          value={waterDensity}
                          min={0}
                          max={1}
                          step={0.01}
                          display={waterDensity === 0.5 ? "Gốc" : `${Math.round(waterDensity * 100)}%`}
                          onChange={(d) => changeWater(waterHex, d)}
                        />
                      </div>
                    </div>
                  )}
                  {hasCap && (
                    <div>
                      <PanelLabel>Màu nắp chai</PanelLabel>
                      <div className="flex flex-wrap items-center gap-2">
                        {CAP_COLORS.map((c) => (
                          <Swatch key={c.hex} color={c.hex} label={c.name} active={capTouched && capHex.toLowerCase() === c.hex} onClick={() => changeCap(c.hex)} />
                        ))}
                        <ColorPick value={capHex} label="Chọn màu nắp tự do" onChange={changeCap} />
                      </div>
                    </div>
                  )}
                </Section>
              )}

              {hasLabel && (
                <Section title="Nhãn chai" defaultOpen={false}>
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
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setImageDrag(true);
                    }}
                    onDragLeave={() => setImageDrag(false)}
                    onDrop={onImageDrop}
                    className={`flex items-center gap-3 rounded-xl border border-dashed p-3 transition ${imageDrag ? "border-slate-900 bg-slate-50" : "border-slate-300"}`}
                  >
                    <ImageIcon className="h-6 w-6 shrink-0 text-slate-400" />
                    <p className="min-w-0 flex-1 text-xs leading-4 text-slate-500">Kéo thả ảnh PNG / JPG vào đây</p>
                    <button type="button" disabled={imageBusy} onClick={() => imageInput.current?.click()} className={`${btn} h-8 shrink-0 rounded-lg px-3 text-xs`}>
                      {imageBusy ? "Đang xử lý…" : labelOn ? "Đổi ảnh" : "Chọn ảnh"}
                    </button>
                  </div>

                  <Slider label="Phóng to / thu nhỏ" value={adjust.zoom} min={0.5} max={3} step={0.01} display={`${adjust.zoom.toFixed(2)}×`} disabled={!labelOn} onChange={(zoom) => changeAdjust({ zoom })} />
                  <Slider label="Dịch ngang" value={adjust.shiftX} min={-0.5} max={0.5} step={0.005} display={`${Math.round(adjust.shiftX * 100)}%`} disabled={!labelOn} onChange={(shiftX) => changeAdjust({ shiftX })} />
                  <Slider label="Dịch dọc" value={adjust.shiftY} min={-0.5} max={0.5} step={0.005} display={`${Math.round(adjust.shiftY * 100)}%`} disabled={!labelOn} onChange={(shiftY) => changeAdjust({ shiftY })} />
                  <Slider label="Xoay" value={adjust.rotate} min={-180} max={180} step={1} display={`${adjust.rotate}°`} disabled={!labelOn} onChange={(rotate) => changeAdjust({ rotate })} />

                  <div className="flex items-center justify-between gap-3">
                    <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
                      <input type="checkbox" checked={adjust.flip} disabled={!labelOn} onChange={(e) => changeAdjust({ flip: e.target.checked })} className="h-4 w-4 accent-black" />
                      Lật ngang
                    </label>
                    <button type="button" disabled={!labelOn} onClick={restoreLabel} className={`${btn} h-8 rounded-lg px-3 text-xs`}>
                      Khôi phục nhãn gốc
                    </button>
                  </div>
                </Section>
              )}

              <Section title="Nền và khung hình" defaultOpen={false}>
                <div>
                  <PanelLabel>Màu nền</PanelLabel>
                  <div className="flex flex-wrap items-center gap-2">
                    {BG_COLORS.map((c) => (
                      <Swatch key={c} color={c} label={`Nền ${c}`} active={!bgTransparent && bgHex.toLowerCase() === c} onClick={() => changeBg(c)} />
                    ))}
                    <ColorPick value={bgHex} label="Chọn màu nền tự do" onChange={changeBg} />
                  </div>
                </div>
                <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
                  <input type="checkbox" checked={bgTransparent} onChange={(e) => changeTransparent(e.target.checked)} className="h-4 w-4 accent-black" />
                  Nền trong suốt
                </label>
                <Slider
                  label="Cỡ khung vuông"
                  value={frameScale}
                  min={0.4}
                  max={1}
                  step={0.01}
                  display={`${Math.round(frameScale * 100)}%`}
                  onChange={setFrameScale}
                />
              </Section>

              <Section title="Ánh sáng" defaultOpen={false}>
                <Slider label="Độ sáng" value={exposure} min={0.6} max={1.6} step={0.01} display={`${Math.round(exposure * 100)}%`} onChange={changeExposure} />
                <Slider label="Cường độ ánh sáng môi trường" value={light.gain} min={0.2} max={2.5} step={0.01} display={`${Math.round(light.gain * 100)}%`} onChange={(gain) => changeLight({ gain })} />
                <Slider label="Xoay hướng ánh sáng" value={light.rotate} min={-180} max={180} step={1} display={`${light.rotate}°`} onChange={(rotate) => changeLight({ rotate })} />
                <div>
                  <PanelLabel>Kiểu màu và tương phản</PanelLabel>
                  <Segmented
                    label="Kiểu tone mapping"
                    value={light.tone}
                    options={(["Neutral", "ACES", "AgX"] as const).map((t) => ({ value: t, label: TONE_LABEL[t] }))}
                    onChange={(tone) => changeLight({ tone })}
                  />
                </div>
                <div className="border-t border-slate-100 pt-3">
                  <PanelLabel>Ánh sáng HDRI (phản chiếu như ảnh chụp thật)</PanelLabel>
                  <input
                    ref={hdriInput}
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
                  <button type="button" onClick={() => hdriInput.current?.click()} className={`${btn} h-9 w-full text-xs`}>
                    {hdriName ? "Đổi file HDRI" : "Chọn file HDRI (.hdr / .exr)"}
                  </button>
                  {hdriName && (
                    <div className="mt-2 flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="truncate">{hdriName}</span>
                      <button type="button" onClick={() => pickHdri(null)} className="shrink-0 font-medium text-slate-900 underline">
                        Bỏ
                      </button>
                    </div>
                  )}
                  <p className="mt-2 text-[11px] leading-4 text-slate-400">Nên dùng file 2K đến 4K. Chọn xong, chai nạp lại một lần và giữ các chỉnh bạn đã làm.</p>
                </div>
                <label className="flex items-center gap-2 text-xs font-medium text-slate-600" title="Giảm độ nét khi xem để mượt hơn trên máy yếu. Ảnh tải về vẫn giữ chất lượng cao.">
                  <input type="checkbox" checked={lite} onChange={(e) => changeLite(e.target.checked)} className="h-4 w-4 accent-black" />
                  Chế độ nhẹ (máy yếu)
                </label>
              </Section>

              {tunes.length > 0 && (
                <Section title="Chỉnh sâu vật liệu" defaultOpen={false}>
                  <p className="-mt-1 text-xs leading-5 text-slate-500">Chỉnh riêng từng vật liệu: nước, nhựa, thủy tinh.</p>
                  {tunes.map((t) => (
                    <TunePanel
                      key={t.id}
                      info={t}
                      onParam={changeTuneParam}
                      onKind={changeTuneKind}
                      onPreset={changeTunePreset}
                      onReset={resetTuneOne}
                    />
                  ))}
                </Section>
              )}
            </>
          )}
        </div>

        {/* Chân bảng: luôn thấy nút tải ảnh */}
        {ready && (
          <div className="space-y-3 border-t border-slate-200 bg-white p-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <PanelLabel>Kích thước (px)</PanelLabel>
                <Segmented
                  label="Kích thước ảnh"
                  value={exportSize}
                  options={EXPORT_SIZES.map((s) => ({
                    value: s as number,
                    label: String(s),
                    disabled: s > sizeLimit,
                    title: s > sizeLimit ? "Thiết bị này không đủ sức xuất cỡ này" : undefined,
                  }))}
                  onChange={setExportSize}
                />
              </div>
              <div>
                <PanelLabel>Độ mịn ảnh</PanelLabel>
                <Segmented
                  label="Độ mịn ảnh"
                  value={exportSamples}
                  options={EXPORT_SAMPLES.map((q) => ({ value: q.n as number, label: q.label }))}
                  onChange={setExportSamples}
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
              <input type="checkbox" checked={exportTransparent || bgTransparent} disabled={bgTransparent} onChange={(e) => setExportTransparent(e.target.checked)} className="h-4 w-4 accent-black" />
              Xuất nền trong suốt
            </label>
            <div className="flex gap-2">
              <button type="button" disabled={exporting !== null} onClick={() => void doExport("save")} className={`${btnPrimary} flex-1`}>
                <DownloadIcon className="h-4 w-4" />
                {exporting === "save" ? "Đang tạo ảnh…" : "Tải ảnh PNG"}
              </button>
              {canCopy && (
                <button
                  type="button"
                  disabled={exporting !== null}
                  onClick={() => void doExport("copy")}
                  title="Sao chép ảnh"
                  aria-label="Sao chép ảnh"
                  className={`${btn} w-10 shrink-0 px-0`}
                >
                  <CopyImageIcon className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        )}
      </aside>

      <style>{`@keyframes studio-slide{0%{transform:translateX(-100%)}100%{transform:translateX(300%)}}`}</style>
    </div>
  );
}
