"use client";

import { useState } from "react";
import { CAP_FINISH_FIELDS, type CapFinish } from "@/lib/studio-3d-materials";
import { PRESET_CATEGORIES, type PresetCategory, type StudioPreset } from "@/services/studio-preset-service";
import { ChevronLeftIcon, LayersIcon } from "@/components/utilities/tool-icons";

/**
 * THƯ VIỆN VẬT LIỆU (bảng chọn nhanh bên trái của 3D Studio).
 * Mọi người chọn một mẫu là áp ngay lên chai. Admin chỉnh vật liệu xong có thể lưu thành mẫu mới,
 * ghi đè (lưu cùng tên), đổi tên hoặc xóa mẫu. Quyền thật nằm ở database (RLS), giao diện chỉ ẩn nút.
 */

type Props = {
  open: boolean;
  onToggle: () => void;
  ready: boolean;
  isAdmin: boolean;
  status: "loading" | "ready" | "error";
  presets: StudioPreset[];
  category: PresetCategory;
  onCategory: (c: PresetCategory) => void;
  /** Nhóm nào chai đang mở có (ví dụ mẫu không có nắp thì ẩn "Nắp"). */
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

/** Màu đại diện của một mẫu để vẽ chấm xem trước. */
function swatchStyle(p: StudioPreset): string {
  if (p.category === "cap") return hexOf(p.data.color);
  const params = (p.data.params ?? {}) as Record<string, unknown>;
  const base = hexOf(params.color);
  if (p.category === "water") {
    const deep = typeof params.deepColor === "string" && HEX.test(params.deepColor) ? params.deepColor : base;
    return `linear-gradient(160deg, ${base} 10%, ${deep} 100%)`;
  }
  return base;
}

function PresetRow({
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
  const glass = p.category === "glass";
  return (
    <li className="group relative">
      <button
        type="button"
        onClick={onApply}
        aria-pressed={active}
        className={`flex w-full items-center gap-3 rounded-xl border p-2 text-left transition ${
          active ? "border-slate-900 bg-slate-50" : "border-transparent bg-slate-50/70 hover:border-slate-300 hover:bg-slate-50"
        } ${isAdmin ? "pr-[3.9rem]" : ""}`}
      >
        <span
          aria-hidden="true"
          className="h-9 w-9 shrink-0 rounded-full border border-white shadow-[0_0_0_1px_rgb(203_213_225),inset_0_-5px_8px_rgba(0,0,0,0.12)]"
          style={{ background: swatchStyle(p), opacity: glass ? 0.8 : 1 }}
        />
        <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-slate-800">{p.name}</span>
      </button>
      {isAdmin && (
        <span className="absolute right-1.5 top-1/2 flex -translate-y-1/2 gap-0.5 opacity-100 lg:opacity-0 lg:transition lg:group-focus-within:opacity-100 lg:group-hover:opacity-100">
          <button
            type="button"
            disabled={busy}
            onClick={onRename}
            title="Đổi tên"
            aria-label={`Đổi tên mẫu ${p.name}`}
            className="grid h-7 w-7 place-items-center rounded-lg text-xs text-slate-500 hover:bg-white hover:text-slate-950 disabled:opacity-40"
          >
            ✎
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onDelete}
            title="Xóa khỏi thư viện"
            aria-label={`Xóa mẫu ${p.name}`}
            className="grid h-7 w-7 place-items-center rounded-lg text-base leading-none text-slate-500 hover:bg-white hover:text-red-600 disabled:opacity-40"
          >
            ×
          </button>
        </span>
      )}
    </li>
  );
}

export function PresetLibrary(props: Props) {
  const { open, onToggle, ready, isAdmin, status, presets, category, onCategory, available, activeId, onApply, cap } = props;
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
    if (!cur) return;
    const n = name.trim();
    if (!n) return;
    void guard(async () => {
      await props.onSave(cur.id, n);
      setName("");
    });
  };

  const rename = (p: StudioPreset) => {
    const n = window.prompt("Tên mới của mẫu:", p.name)?.trim();
    if (n && n !== p.name) void guard(() => props.onRename(p, n));
  };

  const remove = (p: StudioPreset) => {
    if (window.confirm(`Xóa mẫu “${p.name}” khỏi thư viện?`)) void guard(() => props.onDelete(p));
  };

  // Thu gọn: chỉ còn một nút nhỏ để mở lại (khung 3D được trả lại chỗ trống).
  if (!open) {
    return (
      <button
        type="button"
        onClick={onToggle}
        className="mx-2 mt-2 flex items-center justify-center gap-2 rounded-2xl bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-lg shadow-black/10 ring-1 ring-black/5 transition hover:text-slate-950 lg:absolute lg:left-3 lg:top-3 lg:mx-0 lg:mt-0 lg:w-[3.5rem] lg:flex-col lg:gap-1 lg:px-1 lg:py-2.5 lg:text-[11px]"
        aria-label="Mở thư viện vật liệu"
      >
        <LayersIcon className="h-5 w-5" />
        <span className="leading-3">Thư viện</span>
      </button>
    );
  }

  return (
    <aside
      aria-label="Thư viện vật liệu"
      className="mx-2 mt-2 flex max-h-[34dvh] min-w-0 flex-col overflow-hidden rounded-2xl bg-white shadow-lg shadow-black/10 ring-1 ring-black/5 lg:absolute lg:inset-y-3 lg:left-3 lg:mx-0 lg:mt-0 lg:max-h-none lg:w-[15rem]"
    >
      <div className="flex items-center justify-between gap-2 px-3.5 pb-2 pt-3">
        <div className="min-w-0">
          <h2 className="truncate text-sm font-semibold text-slate-950">Thư viện vật liệu</h2>
          <p className="truncate text-[11px] text-slate-400">Bấm một mẫu để áp ngay lên chai</p>
        </div>
        <button
          type="button"
          onClick={onToggle}
          aria-label="Thu gọn thư viện vật liệu"
          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-950"
        >
          <ChevronLeftIcon className="h-5 w-5" />
        </button>
      </div>

      {!ready || !cur ? (
        <p className="px-3.5 pb-4 text-xs leading-5 text-slate-500">Thư viện sẽ hiện khi chai đã nạp xong.</p>
      ) : (
        <>
          <div
            role="radiogroup"
            aria-label="Nhóm vật liệu"
            className="mx-3 grid rounded-xl bg-slate-100 p-0.5"
            style={{ gridTemplateColumns: `repeat(${cats.length}, minmax(0, 1fr))` }}
          >
            {cats.map((c) => (
              <button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={cur.id === c.id}
                onClick={() => onCategory(c.id)}
                className={`rounded-lg px-1 py-1.5 text-[11px] font-medium transition ${
                  cur.id === c.id ? "bg-white text-slate-950 shadow-sm" : "text-slate-500 hover:text-slate-900"
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 pb-3 pt-3 [scrollbar-width:thin]">
            {status === "loading" && <p className="py-3 text-center text-xs text-slate-400">Đang tải thư viện…</p>}
            {status === "error" && (
              <div className="rounded-xl bg-slate-50 p-3 text-center text-xs text-slate-600">
                <p>Chưa tải được thư viện.</p>
                <button type="button" onClick={props.onRetry} className="mt-2 rounded-lg border border-slate-300 bg-white px-3 py-1 font-medium hover:border-slate-900">
                  Thử lại
                </button>
              </div>
            )}
            {status === "ready" && list.length === 0 && (
              <p className="rounded-xl bg-slate-50 px-3 py-4 text-center text-xs leading-5 text-slate-500">
                {isAdmin
                  ? `Chưa có mẫu ${cur.label.toLowerCase()} nào. Chỉnh vật liệu rồi lưu ở ô bên dưới.`
                  : `Chưa có mẫu ${cur.label.toLowerCase()} nào trong thư viện.`}
              </p>
            )}
            {list.length > 0 && (
              <ul className="space-y-1.5" aria-label={`Mẫu ${cur.label.toLowerCase()}`}>
                {list.map((p) => (
                  <PresetRow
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

            {/* Nắp: không có bảng riêng ở tab Vật liệu nên chỉnh ngay tại đây (chỉ Admin mới cần để lưu mẫu) */}
            {cur.id === "cap" && isAdmin && (
              <div className="space-y-3 rounded-xl bg-slate-50 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Chỉnh nắp</p>
                <label className="flex items-center justify-between gap-3 text-xs font-medium text-slate-600">
                  <span>Màu nắp</span>
                  <span
                    style={{ backgroundColor: cap.finish.color }}
                    className="relative block h-8 w-8 cursor-pointer overflow-hidden rounded-full border border-slate-300 shadow-inner"
                  >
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
                      className="mt-1 h-1.5 w-full cursor-pointer accent-black"
                    />
                  </label>
                ))}
              </div>
            )}
          </div>

          {isAdmin && (
            <div className="space-y-2 border-t border-slate-100 bg-slate-50/70 p-3">
              <p className="text-[11px] leading-4 text-slate-500">
                {cur.id === "cap"
                  ? "Lưu thông số nắp đang hiển thị vào nhóm Nắp."
                  : `Lưu vật liệu ${cur.label.toLowerCase()} đang chỉnh (tab Màu sắc / Vật liệu) vào nhóm này. Trùng tên sẽ ghi đè.`}
              </p>
              <div className="flex gap-1.5">
                <input
                  value={name}
                  maxLength={60}
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") save();
                  }}
                  placeholder="Tên mẫu, ví dụ: Nước cam"
                  aria-label="Tên mẫu mới"
                  className="h-9 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={save}
                  disabled={busy || !name.trim()}
                  className="h-9 shrink-0 rounded-lg bg-black px-3 text-xs font-semibold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:bg-slate-300"
                >
                  {busy ? "Đang lưu…" : "Lưu"}
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </aside>
  );
}
