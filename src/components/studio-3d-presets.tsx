"use client";

import { useState } from "react";
import { CAP_FINISH_FIELDS, type CapFinish } from "@/lib/studio-3d-materials";
import { PRESET_CATEGORIES, type PresetCategory, type StudioPreset } from "@/services/studio-preset-service";

/**
 * THƯ VIỆN VẬT LIỆU: cột bên trái của 3D Studio (trên điện thoại là một tab trong bảng dưới).
 * Bấm một ô là áp ngay lên chai. Admin lưu / ghi đè (cùng tên) / đổi tên / xóa mẫu.
 * Quyền thật nằm ở database (RLS), giao diện chỉ ẩn nút.
 */

type Props = {
  ready: boolean;
  isAdmin: boolean;
  status: "loading" | "ready" | "error";
  presets: StudioPreset[];
  category: PresetCategory;
  onCategory: (c: PresetCategory) => void;
  /** Nhóm nào chai đang mở có (ví dụ chai không có nắp thì ẩn "Nắp"). */
  available: Record<PresetCategory, boolean>;
  activeId: string | null;
  onApply: (p: StudioPreset) => void;
  onSave: (category: PresetCategory, name: string) => Promise<void>;
  onRename: (p: StudioPreset, name: string) => Promise<void>;
  onDelete: (p: StudioPreset) => Promise<void>;
  onRetry: () => void;
  cap: { finish: CapFinish; onChange: (patch: Partial<CapFinish>) => void };
};

const HEX = /^#[0-9a-fA-F]{6}$/;
const hexOf = (v: unknown, d = "#cbd5e1") => (typeof v === "string" && HEX.test(v) ? v : d);
const GLOSS = "linear-gradient(135deg, rgba(255,255,255,0.55) 0%, rgba(255,255,255,0) 52%)";

/** Nền ô xem trước: màu của mẫu + một lớp bóng nhẹ. */
function tileBackground(p: StudioPreset): string {
  if (p.category === "cap") return `${GLOSS}, ${hexOf(p.data.color)}`;
  const params = (p.data.params ?? {}) as Record<string, unknown>;
  const base = hexOf(params.color);
  if (p.category === "water") {
    const deep = typeof params.deepColor === "string" && HEX.test(params.deepColor) ? params.deepColor : base;
    return `${GLOSS}, linear-gradient(170deg, ${base} 0%, ${deep} 100%)`;
  }
  return `${GLOSS}, ${base}`;
}

const smallBtn =
  "grid h-5 w-5 place-items-center rounded-md bg-white/90 text-[11px] leading-none text-slate-600 shadow-sm ring-1 ring-black/5 transition hover:bg-white disabled:opacity-40";

function Tile({
  p,
  active,
  isAdmin,
  busy,
  onApply,
  onRename,
  onDelete,
}: {
  p: StudioPreset;
  active: boolean;
  isAdmin: boolean;
  busy: boolean;
  onApply: () => void;
  onRename: () => void;
  onDelete: () => void;
}) {
  return (
    <li className="group relative min-w-0">
      <button type="button" onClick={onApply} aria-pressed={active} className="block w-full text-left" title={p.name}>
        <span
          className={`block aspect-square w-full rounded-lg border transition ${
            active ? "border-slate-900 ring-2 ring-slate-900/20" : "border-slate-200 group-hover:border-slate-400"
          }`}
          style={{ background: tileBackground(p) }}
        />
        <span className={`mt-1 block truncate text-center text-[11px] leading-tight ${active ? "font-semibold text-slate-950" : "font-medium text-slate-600"}`}>{p.name}</span>
      </button>
      {isAdmin && (
        <span className="absolute right-0.5 top-0.5 flex gap-0.5 opacity-100 lg:opacity-0 lg:transition lg:group-focus-within:opacity-100 lg:group-hover:opacity-100">
          <button type="button" disabled={busy} onClick={onRename} title="Đổi tên" aria-label={`Đổi tên ${p.name}`} className={smallBtn}>
            ✎
          </button>
          <button type="button" disabled={busy} onClick={onDelete} title="Xóa" aria-label={`Xóa ${p.name}`} className={`${smallBtn} hover:text-red-600`}>
            ×
          </button>
        </span>
      )}
    </li>
  );
}

export function PresetLibrary(props: Props) {
  const { ready, isAdmin, status, presets, category, onCategory, available, activeId, onApply, cap } = props;
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  const cats = PRESET_CATEGORIES.filter((c) => available[c.id]);
  const cur = cats.find((c) => c.id === category) ?? cats[0];
  const list = cur ? presets.filter((p) => p.category === cur.id) : [];

  const guard = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  const save = () => {
    const n = name.trim();
    if (!cur || !n || busy) return;
    void guard(async () => {
      await props.onSave(cur.id, n);
      setName("");
    });
  };

  const rename = (p: StudioPreset) => {
    const n = window.prompt("Tên mới:", p.name)?.trim();
    if (n && n !== p.name) void guard(() => props.onRename(p, n));
  };

  const remove = (p: StudioPreset) => {
    if (window.confirm(`Xóa “${p.name}”?`)) void guard(() => props.onDelete(p));
  };

  if (!ready || !cur) {
    return (
      <div className="grid h-full min-h-24 place-items-center p-4">
        <span className="h-1 w-16 animate-pulse rounded-full bg-slate-200" aria-label="Đang tải" />
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center justify-between px-3 pb-2 pt-3">
        <h2 className="text-sm font-semibold tracking-tight text-slate-900">Thư viện vật liệu</h2>
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium tabular-nums text-slate-500">{list.length}</span>
      </div>
      <div role="radiogroup" aria-label="Nhóm vật liệu" className="grid shrink-0 grid-cols-2 gap-1 px-3">
        {cats.map((c) => (
          <button
            key={c.id}
            type="button"
            role="radio"
            aria-checked={cur.id === c.id}
            onClick={() => onCategory(c.id)}
            className={`h-8 whitespace-nowrap rounded-lg border px-2 text-xs font-medium transition ${
              cur.id === c.id ? "border-slate-900 bg-slate-900 text-white shadow-sm" : "border-slate-200 bg-white text-slate-600 hover:border-slate-400 hover:text-slate-950"
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3 pt-2.5 [scrollbar-width:thin]">
        {status === "loading" && <div className="mx-auto mt-6 h-1 w-16 animate-pulse rounded-full bg-slate-200" aria-label="Đang tải" />}
        {status === "error" && (
          <button type="button" onClick={props.onRetry} className="mx-auto mt-4 block rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-slate-900">
            Thử lại
          </button>
        )}
        {status === "ready" && list.length === 0 && <p className="mt-6 text-center text-xs text-slate-300">—</p>}
        {list.length > 0 && (
          <ul className="grid grid-cols-3 gap-x-2 gap-y-2.5" aria-label={cur.label}>
            {list.map((p) => (
              <Tile
                key={p.id}
                p={p}
                active={activeId === p.id}
                isAdmin={isAdmin}
                busy={busy}
                onApply={() => onApply(p)}
                onRename={() => rename(p)}
                onDelete={() => remove(p)}
              />
            ))}
          </ul>
        )}

        {/* Nắp không có bảng riêng ở tab Vật liệu → Admin chỉnh ngay tại đây rồi lưu */}
        {cur.id === "cap" && isAdmin && (
          <details className="group mt-4 border-t border-slate-100 pt-3">
            <summary className="flex cursor-pointer list-none items-center justify-between text-[11px] font-medium text-slate-500 [&::-webkit-details-marker]:hidden">
              Chỉnh nắp
              <svg viewBox="0 0 24 24" className="h-4 w-4 transition group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m6 9 6 6 6-6" />
              </svg>
            </summary>
            <div className="mt-3 space-y-3">
              <label className="flex items-center justify-between gap-3 text-xs font-medium text-slate-600">
                <span>Màu</span>
                <span style={{ backgroundColor: cap.finish.color }} className="relative block h-6 w-6 cursor-pointer overflow-hidden rounded-full border border-slate-300">
                  <input
                    type="color"
                    aria-label="Màu nắp"
                    value={cap.finish.color}
                    onChange={(e) => cap.onChange({ color: e.target.value })}
                    className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                  />
                </span>
              </label>
              {CAP_FINISH_FIELDS.map((f) => (
                <label key={f.k} className="block">
                  <span className="flex items-center justify-between gap-3 text-xs font-medium text-slate-600">
                    <span>{f.label}</span>
                    <span className="tabular-nums text-slate-400">{cap.finish[f.k].toFixed(2)}</span>
                  </span>
                  <input
                    type="range"
                    min={f.min}
                    max={f.max}
                    step={f.step}
                    value={cap.finish[f.k]}
                    onChange={(e) => cap.onChange({ [f.k]: Number(e.target.value) })}
                    className="mt-1 h-1 w-full cursor-pointer accent-black"
                  />
                </label>
              ))}
            </div>
          </details>
        )}
      </div>

      {isAdmin && (
        <div className="flex shrink-0 gap-1.5 border-t border-slate-200 p-2.5">
          <input
            value={name}
            maxLength={60}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") save();
            }}
            placeholder={`Lưu ${cur.label.toLowerCase()} hiện tại…`}
            aria-label="Tên mẫu"
            className="h-8 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
          />
          <button
            type="button"
            onClick={save}
            disabled={busy || !name.trim()}
            className="h-8 shrink-0 rounded-lg bg-black px-3 text-xs font-semibold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            Lưu
          </button>
        </div>
      )}
    </div>
  );
}
