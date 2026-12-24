"use client";

import { useEffect, useRef, useState } from "react";
import { BOOTH_LIGHT, createBooth, drawLabel, type Booth, type BoothLight, type Fit, type LabelTarget } from "@/lib/studio-3d-booth";
import { DEFAULT_HDRI, STUDIO_BOOTHS } from "@/lib/studio-3d-catalog";
import { isWeakDevice } from "@/lib/studio-3d";
import { validateImageFile } from "@/utils/image";

const btn = "inline-flex min-h-9 items-center justify-center rounded-lg border border-slate-200 bg-white px-3 text-[12px] font-medium text-slate-800 hover:border-slate-900 disabled:opacity-40";
const btnDark = "inline-flex min-h-9 items-center justify-center rounded-lg bg-black px-3 text-[12px] font-semibold text-white hover:bg-slate-700 disabled:bg-slate-300";

function Range({ label, value, min, max, step = 0.01, onChange }: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void }) {
  return (
    <label className="grid grid-cols-[6.5rem_1fr] items-center gap-2 text-[12px] text-slate-600">
      {label}
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-black" />
    </label>
  );
}

function LabelDialog({ target, onClose, onApply, onRestore }: { target: LabelTarget; onClose: () => void; onApply: (i: HTMLImageElement, f: Fit) => void; onRestore: () => void }) {
  const [image, setImage] = useState(target.image);
  const [fit, setFit] = useState<Fit>(target.fit);
  const [error, setError] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const set = (p: Partial<Fit>) => setFit((f) => ({ ...f, ...p }));

  useEffect(() => {
    if (canvas.current && image) drawLabel(canvas.current, image, target.aspect, fit, 720);
  }, [image, fit, target.aspect]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);

  const pick = (file?: File) => {
    if (!file) return;
    const problem = validateImageFile(file);
    if (problem) return setError(problem);
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      setError("");
      setImage(img);
      set({ x: 0, y: 0, zoom: 1 });
    };
    img.onerror = () => setError("Không đọc được ảnh này.");
    img.src = url;
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/45 p-3" role="dialog" aria-modal="true" aria-label={`Thay nhãn ${target.name}`}>
      <div className="flex max-h-full w-full max-w-xl flex-col gap-3 overflow-y-auto rounded-2xl bg-white p-4">
        <h2 className="text-base font-semibold">
          Thay nhãn {target.name}
          <span className="ml-2 text-xs font-normal text-slate-500">tỉ lệ rộng / cao {target.aspect.toFixed(2)}</span>
        </h2>
        <label
          className="grid min-h-48 cursor-pointer place-items-center rounded-xl border border-dashed border-slate-300 bg-slate-100 p-3 text-sm text-slate-600"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            pick(e.dataTransfer.files[0]);
          }}
        >
          <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
          {image ? (
            <canvas
              ref={canvas}
              className="max-h-[45dvh] max-w-full cursor-move touch-none shadow"
              onClick={(e) => e.preventDefault()}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                drag.current = { x: e.clientX, y: e.clientY };
              }}
              onPointerMove={(e) => {
                const d = drag.current;
                if (!d) return;
                const r = e.currentTarget.getBoundingClientRect();
                drag.current = { x: e.clientX, y: e.clientY };
                setFit((f) => ({ ...f, x: f.x + (e.clientX - d.x) / r.width, y: f.y + (e.clientY - d.y) / r.height }));
              }}
              onPointerUp={() => (drag.current = null)}
            />
          ) : (
            "Chọn hoặc thả ảnh PNG, JPG vào đây"
          )}
        </label>
        {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
        {image && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <label className={`${btn} cursor-pointer`}>
                Đổi ảnh
                <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
              </label>
              {(["cover", "contain", "stretch"] as const).map((m) => (
                <button key={m} type="button" aria-pressed={fit.mode === m} className={fit.mode === m ? btnDark : btn} onClick={() => set({ mode: m, x: 0, y: 0, zoom: 1 })}>
                  {{ cover: "Lấp đầy", contain: "Vừa khít", stretch: "Kéo giãn" }[m]}
                </button>
              ))}
              <button type="button" className={btn} onClick={() => set({ turn: (fit.turn + 90) % 360 })}>Xoay 90°</button>
              <label className="flex items-center gap-1 text-xs">
                Màu nền
                <input type="color" value={fit.bg} onChange={(e) => set({ bg: e.target.value })} />
              </label>
            </div>
            <Range label="Phóng to" value={fit.zoom} min={0.2} max={4} onChange={(zoom) => set({ zoom })} />
            {target.hasUv && (
              <label className="flex items-center gap-2 text-xs text-slate-600">
                <input type="checkbox" checked={fit.useUv} onChange={(e) => set({ useUv: e.target.checked })} />
                Mặt cong: dán theo UV của mô hình
              </label>
            )}
          </>
        )}
        <div className="flex justify-between gap-2">
          <button type="button" className={btn} disabled={!target.image} onClick={onRestore}>Nhãn gốc</button>
          <div className="flex gap-2">
            <button type="button" className={btn} onClick={onClose}>Hủy</button>
            <button type="button" className={btnDark} disabled={!image} onClick={() => image && onApply(image, fit)}>Dán nhãn</button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function BoothStudio({ active, initialId, onExit }: { active: boolean; initialId: string | null; onExit: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const booth = useRef<Booth | null>(null);
  const [source, setSource] = useState<{ url: string; name: string } | null>(() => {
    const b = STUDIO_BOOTHS.find((x) => x.id === initialId) ?? STUDIO_BOOTHS[0];
    return b ? { url: b.glb, name: b.name } : null;
  });
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [labels, setLabels] = useState<{ id: string; name: string }[]>([]);
  const [light, setLight] = useState<BoothLight>(BOOTH_LIGHT);
  const [target, setTarget] = useState<LabelTarget | null>(null);
  const latest = useRef({ light, active });

  useEffect(() => {
    latest.current = { light, active };
    booth.current?.setLight(light);
  }, [light, active]);
  useEffect(() => booth.current?.setActive(active), [active]);

  useEffect(() => {
    const el = host.current;
    if (!el || !source) return;
    let alive = true;
    setStatus("loading");
    setTarget(null);
    setLabels([]);
    const lite = isWeakDevice();
    createBooth(el, source.url, { hdri: DEFAULT_HDRI.url, lite, onPick: setTarget })
      .then((b) => {
        if (!alive) return b.dispose();
        booth.current = b;
        b.setLight({ ...latest.current.light, ao: latest.current.light.ao && !lite });
        if (lite) setLight((l) => ({ ...l, ao: false }));
        b.setActive(latest.current.active);
        setLabels(b.labels);
        setStatus("ready");
      })
      .catch((e) => {
        console.error(e);
        if (alive) setStatus("error");
      });
    return () => {
      alive = false;
      booth.current?.dispose();
      booth.current = null;
    };
  }, [source]);
  // thu hồi blob của tệp cũ khi đổi tệp
  useEffect(() => () => void (source?.url.startsWith("blob:") && URL.revokeObjectURL(source.url)), [source]);

  const set = (p: Partial<BoothLight>) => setLight((l) => ({ ...l, ...p }));
  const ready = status === "ready";
  const save = async () => {
    const blob = await booth.current?.snapshot();
    if (!blob) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `gian-hang-${Date.now()}.png`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  };

  return (
    <div className={`fixed inset-x-0 bottom-0 top-[calc(3.5rem+1px)] z-30 flex-col bg-white text-slate-900 lg:flex-row ${active ? "flex" : "hidden"}`}>
      <main className="relative min-h-[45dvh] flex-1 overflow-hidden bg-slate-200">
        <div ref={host} className="absolute inset-0" />
        {status !== "ready" && (
          <p role="status" className="pointer-events-none absolute inset-0 grid place-items-center p-6 text-center text-sm text-slate-600">
            {status === "loading" ? "Đang dựng gian hàng…" : status === "error" ? "Không mở được tệp này. Hãy thử một tệp .glb khác." : "Mở tệp .glb gian hàng ở bảng bên để bắt đầu."}
          </p>
        )}
      </main>
      <aside aria-label="Gian hàng 3D" className="flex max-h-[45dvh] w-full flex-col gap-4 overflow-y-auto border-slate-200 p-3 lg:max-h-none lg:w-[21rem] lg:border-l">
        <button type="button" className={btn} onClick={onExit}>Quay lại chai và lon</button>
        <section className="space-y-2">
          <h2 className="text-sm font-semibold">Gian hàng 3D</h2>
          {STUDIO_BOOTHS.map((b) => (
            <button key={b.id} type="button" className={`${source?.url === b.glb ? btnDark : btn} w-full`} onClick={() => setSource({ url: b.glb, name: b.name })}>{b.name}</button>
          ))}
          <label className={`${btn} w-full cursor-pointer`}>
            Mở tệp .glb từ máy
            <input
              type="file"
              accept=".glb"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) setSource({ url: URL.createObjectURL(f), name: f.name });
              }}
            />
          </label>
          {source && <p className="truncate text-xs text-slate-500">{source.name}</p>}
        </section>
        {ready && (
          <>
            <section className="space-y-1">
              <h2 className="text-sm font-semibold">Nhãn</h2>
              {labels.length === 0 && <p className="text-xs text-slate-500">Chưa có vật thể nào có tên kết thúc bằng “label”. Hãy đặt lại tên trong tệp 3D rồi mở lại.</p>}
              {labels.map((l) => (
                <button key={l.id} type="button" className="block w-full rounded px-2 py-1.5 text-left text-[12px] hover:bg-slate-100" onClick={() => booth.current?.pickByName(l.id)}>{l.name}</button>
              ))}
            </section>
            <section className="space-y-2">
              <h2 className="text-sm font-semibold">Ánh sáng và bóng đổ</h2>
              <Range label="Nắng" value={light.sun} min={0} max={5} onChange={(sun) => set({ sun })} />
              <Range label="Hướng nắng" value={light.azimuth} min={-180} max={180} step={1} onChange={(azimuth) => set({ azimuth })} />
              <Range label="Độ cao nắng" value={light.elevation} min={10} max={85} step={1} onChange={(elevation) => set({ elevation })} />
              <Range label="Đèn trần" value={light.lamps} min={0} max={3} onChange={(lamps) => set({ lamps })} />
              <Range label="Môi trường" value={light.env} min={0} max={1.5} onChange={(env) => set({ env })} />
              <Range label="Độ sáng" value={light.exposure} min={0.5} max={1.8} onChange={(exposure) => set({ exposure })} />
              <Range label="Sàn phản chiếu" value={light.reflect} min={0} max={0.6} onChange={(reflect) => set({ reflect })} />
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={light.ao} onChange={(e) => set({ ao: e.target.checked })} />Bóng tiếp xúc ở góc và chân vật thể</label>
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={light.dark} onChange={(e) => set({ dark: e.target.checked, env: e.target.checked ? 0.25 : BOOTH_LIGHT.env, sun: e.target.checked ? 0.6 : BOOTH_LIGHT.sun })} />Không gian tối (hội chợ buổi tối)</label>
            </section>
            <div className="flex gap-2">
              <button type="button" className={`${btnDark} flex-1`} onClick={() => void save()}>Xuất PNG</button>
              <button type="button" className={btn} onClick={() => booth.current?.resetView()}>Đặt lại góc nhìn</button>
            </div>
          </>
        )}
      </aside>
      {target && active && (
        <LabelDialog
          key={target.key}
          target={target}
          onClose={() => setTarget(null)}
          onApply={(img, fit) => {
            booth.current?.apply(target.key, img, fit);
            setTarget(null);
          }}
          onRestore={() => {
            booth.current?.restore(target.key);
            setTarget(null);
          }}
        />
      )}
    </div>
  );
}
