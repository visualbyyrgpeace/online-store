"use client";

import { useState } from "react";
import { type PresetCategory, type StudioPreset } from "@/services/studio-preset-service";

/**
 * PRESETS: danh sách mẫu vật liệu, nhúng trong từng nhóm của bảng Materials (cột trái 3D Studio).
 * Bấm một ô là áp ngay lên chai. Admin lưu / ghi đè (cùng tên) / đổi tên / xóa mẫu.
 * Quyền thật nằm ở database (RLS), giao diện chỉ ẩn nút.
 */

type Props = {
  ready: boolean;
  isAdmin: boolean;
  status: "loading" | "ready" | "error";
  presets: StudioPreset[];
  category: PresetCategory;
  /** Các nhóm mẫu được hiện (ví dụ Body = plastic + glass). */
  cats: PresetCategory[];
  onCategory: (c: PresetCategory) => void;
  /** Nhóm nào chai đang mở có (ví dụ chai không có nắp thì ẩn "Nắp"). */
  available: Record<PresetCategory, boolean>;
  activeId: string | null;
  onApply: (p: StudioPreset) => void;
  onSave: (category: PresetCategory, name: string) => Promise<void>;
  onRename: (p: StudioPreset, name: string) => Promise<void>;
  onDelete: (p: StudioPreset) => Promise<void>;
  onRetry: () => void;
};

const CAT_LABEL: Record<PresetCategory, string> = { water: "Water", plastic: "Plastic", glass: "Glass", cap: "Cap" };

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
          <button type="button" disabled={busy} onClick={onRename} title="Rename" aria-label={`Rename ${p.name}`} className={smallBtn}>
            ✎
          </button>
          <button type="button" disabled={busy} onClick={onDelete} title="Delete" aria-label={`Delete ${p.name}`} className={`${smallBtn} hover:text-red-600`}>
            ×
          </button>
        </span>
      )}
    </li>
  );
}

export function PresetLibrary(props: Props) {
  const { ready, isAdmin, status, presets, category, cats: allowed, onCategory, available, activeId, onApply } = props;
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  const cats = allowed.filter((c) => available[c]);
  const cur = cats.find((c) => c === category) ?? cats[0];
  const list = cur ? presets.filter((p) => p.category === cur) : [];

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
      await props.onSave(cur, n);
      setName("");
    });
  };

  const rename = (p: StudioPreset) => {
    const n = window.prompt("New name:", p.name)?.trim();
    if (n && n !== p.name) void guard(() => props.onRename(p, n));
  };

  const remove = (p: StudioPreset) => {
    if (window.confirm(`Delete “${p.name}”?`)) void guard(() => props.onDelete(p));
  };

  if (!ready || !cur) {
    return <div className="mx-auto my-4 h-1 w-16 animate-pulse rounded-full bg-slate-200" aria-label="Loading" />;
  }

  return (
    <div className="space-y-2.5">
      {cats.length > 1 && (
        <div role="radiogroup" aria-label="Preset type" className="grid grid-cols-2 rounded-lg bg-slate-100 p-0.5">
          {cats.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={cur === c}
              onClick={() => onCategory(c)}
              className={`rounded-md px-2 py-1.5 text-xs font-medium transition ${cur === c ? "bg-white text-slate-950 shadow-sm" : "text-slate-500 hover:text-slate-900"}`}
            >
              {CAT_LABEL[c]}
            </button>
          ))}
        </div>
      )}

      {status === "loading" && <div className="mx-auto my-4 h-1 w-16 animate-pulse rounded-full bg-slate-200" aria-label="Loading" />}
      {status === "error" && (
        <button type="button" onClick={props.onRetry} className="mx-auto block rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-slate-900">
          Retry
        </button>
      )}
      {status === "ready" && list.length === 0 && <p className="py-3 text-center text-xs text-slate-400">No presets yet</p>}
      {list.length > 0 && (
        <ul className="grid grid-cols-4 gap-x-1.5 gap-y-2" aria-label={CAT_LABEL[cur]}>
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

      {isAdmin && (
        <div className="flex gap-1.5 pt-1">
          <input
            value={name}
            maxLength={60}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") save();
            }}
            placeholder={`Save current ${CAT_LABEL[cur].toLowerCase()} as…`}
            aria-label="Preset name"
            className="h-8 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
          />
          <button
            type="button"
            onClick={save}
            disabled={busy || !name.trim()}
            className="h-8 shrink-0 rounded-lg bg-black px-3 text-xs font-semibold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            Save
          </button>
        </div>
      )}
    </div>
  );
}
