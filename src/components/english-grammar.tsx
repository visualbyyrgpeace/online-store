"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useQuery } from "@/hooks/use-query";
import {
  GRAMMAR_LEVELS,
  MEMORY_GROUPS,
  type Accent,
  type GrammarLevel,
  type GrammarTopic,
  type MemoryGroup,
} from "@/lib/english-grammar";
import { isCalendarAdmin } from "@/services/calendar-service";

type Tab = "grammar" | "memory";
type Hide = "none" | "vi" | "en";
type Store = { k: Record<string, true>; tab: Tab; lvl: string; gHide: boolean; mHide: Hide };

const DEFAULT_STORE: Store = { k: {}, tab: "grammar", lvl: GRAMMAR_LEVELS[0]?.id ?? "a1", gHide: false, mHide: "none" };

function loadStore(key: string): Store {
  try {
    const o = JSON.parse(window.localStorage.getItem(key) ?? "null") as Partial<Store> | null;
    if (!o || typeof o !== "object") return DEFAULT_STORE;
    const k: Store["k"] = {};
    if (o.k && typeof o.k === "object") for (const [id, v] of Object.entries(o.k)) if (v) k[id] = true;
    return {
      k,
      tab: o.tab === "memory" ? "memory" : "grammar",
      lvl: GRAMMAR_LEVELS.some((l) => l.id === o.lvl) ? (o.lvl as string) : DEFAULT_STORE.lvl,
      gHide: o.gHide === true,
      mHide: o.mHide === "vi" || o.mHide === "en" ? o.mHide : "none",
    };
  } catch {
    return DEFAULT_STORE;
  }
}

function speak(text: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "en-US";
  u.rate = 0.9;
  const voice = window.speechSynthesis.getVoices().find((v) => v.lang === "en-US");
  if (voice) u.voice = voice;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(u);
}

/** Mỗi cấp một màu riêng để nhìn là nhận ra ngay đang ở cấp nào. */
const ACCENT: Record<Accent, { bar: string; soft: string; text: string; ring: string; solid: string }> = {
  emerald: { bar: "bg-emerald-500", soft: "bg-emerald-50", text: "text-emerald-700", ring: "border-emerald-500", solid: "bg-emerald-600" },
  sky: { bar: "bg-sky-500", soft: "bg-sky-50", text: "text-sky-700", ring: "border-sky-500", solid: "bg-sky-600" },
  amber: { bar: "bg-amber-500", soft: "bg-amber-50", text: "text-amber-700", ring: "border-amber-500", solid: "bg-amber-600" },
  violet: { bar: "bg-violet-500", soft: "bg-violet-50", text: "text-violet-700", ring: "border-violet-500", solid: "bg-violet-600" },
};

const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-950";

function SpeakerIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M11 5 6 9H3v6h3l5 4V5z" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="m5 12 5 5L20 7" />
    </svg>
  );
}

function ProgressBar({ value, total, barClass = "bg-slate-950" }: { value: number; total: number; barClass?: string }) {
  const pct = total ? Math.round((value / total) * 100) : 0;
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={value}>
      <div className={`h-full rounded-full transition-all duration-500 ${barClass}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

function SpeakBtn({ text, label }: { text: string; label: string }) {
  return (
    <button
      type="button"
      onClick={() => speak(text)}
      aria-label={label}
      className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-950 active:scale-90 ${focusRing}`}
    >
      <SpeakerIcon />
    </button>
  );
}

function DoneBtn({ done, onClick, label, accent }: { done: boolean; onClick: () => void; label: string; accent?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={done}
      aria-label={label}
      title={done ? "Bỏ đánh dấu đã thuộc" : "Đánh dấu đã thuộc"}
      className={`grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 transition active:scale-90 ${focusRing} ${
        done ? `${accent ?? "bg-slate-950"} border-transparent text-white` : "border-slate-300 text-transparent hover:border-slate-500"
      }`}
    >
      <CheckIcon />
    </button>
  );
}

function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className={`inline-flex items-center gap-2.5 rounded-full py-1 pr-1 text-sm font-medium text-slate-700 ${focusRing}`}
    >
      <span className={`relative h-6 w-10 rounded-full transition ${on ? "bg-slate-950" : "bg-slate-300"}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-[1.125rem]" : "left-0.5"}`} />
      </span>
      {label}
    </button>
  );
}

function TopicCard({
  topic,
  index,
  level,
  done,
  hidden,
  onToggle,
  onReveal,
}: {
  topic: GrammarTopic;
  index: number;
  level: GrammarLevel;
  done: boolean;
  hidden: boolean;
  onToggle: () => void;
  onReveal: () => void;
}) {
  const a = ACCENT[level.accent];
  return (
    <li className={`rounded-3xl border bg-white p-4 shadow-sm transition sm:p-5 ${done ? "border-slate-200 opacity-75" : "border-slate-200"}`}>
      <div className="flex items-start gap-3">
        <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-semibold ${a.soft} ${a.text}`}>{index + 1}</span>
        <h3 className="min-w-0 flex-1 pt-1 text-base font-semibold leading-snug text-slate-950">{topic.title}</h3>
        <DoneBtn done={done} onClick={onToggle} label={`Đã thuộc: ${topic.title}`} accent={a.solid} />
      </div>

      {hidden ? (
        <button
          type="button"
          onClick={onReveal}
          className={`mt-3 w-full rounded-2xl border-2 border-dashed border-slate-300 px-4 py-6 text-center text-sm font-medium text-slate-500 transition hover:border-slate-500 hover:text-slate-900 ${focusRing}`}
        >
          Nhớ công thức rồi chứ? Chạm để xem đáp án
        </button>
      ) : (
        <div className="mt-3 space-y-3">
          <pre className={`whitespace-pre-wrap rounded-2xl ${a.soft} px-4 py-3 font-mono text-[13px] leading-6 text-slate-900 sm:text-sm`}>{topic.f}</pre>
          <div className="flex items-start gap-2 px-1">
            <SpeakBtn text={topic.e} label={`Đọc câu ví dụ: ${topic.e}`} />
            <p className="min-w-0 pt-1 text-sm leading-6">
              <span className="font-medium text-slate-950">{topic.e}</span>
              <span className="block text-slate-500">{topic.v}</span>
            </p>
          </div>
        </div>
      )}
    </li>
  );
}

function MemoryCard({
  group,
  known,
  hide,
  revealed,
  onToggle,
  onReveal,
}: {
  group: MemoryGroup;
  known: Record<string, true>;
  hide: Hide;
  revealed: Set<string>;
  onToggle: (id: string) => void;
  onReveal: (id: string) => void;
}) {
  const ids = group.items.map((i) => `${group.id}:${i.en}`);
  const count = ids.filter((id) => known[id]).length;
  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <header className="mb-3">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="text-base font-semibold text-slate-950">{group.title}</h3>
          <span className="text-xs font-medium tabular-nums text-slate-500">
            {count}/{group.items.length}
          </span>
        </div>
        <p className="mt-0.5 text-xs text-slate-500">{group.hint}</p>
        <div className="mt-2">
          <ProgressBar value={count} total={group.items.length} />
        </div>
      </header>
      <ul className="divide-y divide-slate-100">
        {group.items.map((item) => {
          const id = `${group.id}:${item.en}`;
          const open = revealed.has(id);
          const hideEn = hide === "en" && !open;
          const hideVi = hide === "vi" && !open;
          const cover = (label: string, side: "en" | "vi") => (
            <button
              type="button"
              onClick={() => onReveal(id)}
              aria-label={`Hiện ${side === "en" ? "tiếng Anh" : "nghĩa"}`}
              className={`w-full rounded-xl bg-slate-100 px-3 py-1.5 text-left text-sm text-slate-400 transition hover:bg-slate-200 ${focusRing}`}
            >
              {label}
            </button>
          );
          return (
            <li key={id} className={`flex items-center gap-2 py-2 ${known[id] ? "opacity-60" : ""}`}>
              <SpeakBtn text={item.en} label={`Đọc: ${item.en}`} />
              <div className="grid min-w-0 flex-1 grid-cols-2 items-center gap-3">
                <div className="min-w-0 text-base font-semibold text-slate-950">{hideEn ? cover("•••", "en") : item.en}</div>
                <div className="min-w-0 text-sm text-slate-600">{hideVi ? cover("Chạm để hiện nghĩa", "vi") : item.vi}</div>
              </div>
              <DoneBtn done={Boolean(known[id])} onClick={() => onToggle(id)} label={`Đã thuộc: ${item.en}`} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function GrammarBoard({ userId }: { userId: string }) {
  const storeKey = `english-grammar-v1:${userId}`;
  const [store, setStore] = useState<Store>(() => loadStore(storeKey));
  const [revealed, setRevealed] = useState<Set<string>>(() => new Set());
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(storeKey, JSON.stringify(store));
    } catch {
      /* bộ nhớ đầy hoặc bị chặn: vẫn học bình thường, chỉ không lưu */
    }
  }, [store, storeKey]);

  const patch = (p: Partial<Store>) => setStore((s) => ({ ...s, ...p }));
  const toggle = (id: string) =>
    setStore((s) => {
      const k = { ...s.k };
      if (k[id]) delete k[id];
      else k[id] = true;
      return { ...s, k };
    });
  const reveal = (id: string) => setRevealed((r) => new Set(r).add(id));
  const clearReveal = () => setRevealed(new Set());

  const level = GRAMMAR_LEVELS.find((l) => l.id === store.lvl) ?? GRAMMAR_LEVELS[0];
  const levelDone = (l: GrammarLevel) => l.topics.filter((t) => store.k[t.id]).length;

  const totals = useMemo(() => {
    const g = GRAMMAR_LEVELS.reduce((n, l) => n + l.topics.length, 0);
    const m = MEMORY_GROUPS.reduce((n, gr) => n + gr.items.length, 0);
    return { g, m };
  }, []);
  const gDone = GRAMMAR_LEVELS.reduce((n, l) => n + levelDone(l), 0);
  const mDone = MEMORY_GROUPS.reduce((n, gr) => n + gr.items.filter((i) => store.k[`${gr.id}:${i.en}`]).length, 0);

  if (!level) return null;
  const a = ACCENT[level.accent];

  const tabBtn = (t: Tab, label: string, sub: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={store.tab === t}
      onClick={() => {
        patch({ tab: t });
        clearReveal();
      }}
      className={`flex-1 rounded-full px-4 py-2.5 text-sm font-semibold transition ${focusRing} ${
        store.tab === t ? "bg-slate-950 text-white shadow" : "text-slate-600 hover:text-slate-950"
      }`}
    >
      {label}
      <span className={`ml-1.5 text-xs font-medium tabular-nums ${store.tab === t ? "text-slate-300" : "text-slate-400"}`}>{sub}</span>
    </button>
  );

  const hideBtn = (h: Hide, label: string) => (
    <button
      type="button"
      aria-pressed={store.mHide === h}
      onClick={() => {
        patch({ mHide: h });
        clearReveal();
      }}
      className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition ${focusRing} ${
        store.mHide === h ? "bg-slate-950 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <Link href="/utilities/english/" className={`inline-flex items-center gap-1.5 rounded-full text-sm font-medium text-slate-500 hover:text-slate-950 ${focusRing}`}>
          <span aria-hidden>←</span> Về thẻ từ
        </Link>
        <p className="text-xs text-slate-400">Tiến độ lưu trên thiết bị này</p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Công thức đã thuộc</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-950">
            {gDone}
            <span className="text-base font-medium text-slate-400"> / {totals.g}</span>
          </p>
          <div className="mt-2">
            <ProgressBar value={gDone} total={totals.g} />
          </div>
        </div>
        <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Bảng ghi nhớ đã thuộc</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-950">
            {mDone}
            <span className="text-base font-medium text-slate-400"> / {totals.m}</span>
          </p>
          <div className="mt-2">
            <ProgressBar value={mDone} total={totals.m} />
          </div>
        </div>
      </div>

      <div role="tablist" className="flex gap-1 rounded-full border border-slate-200 bg-white p-1 shadow-sm">
        {tabBtn("grammar", "Công thức", `${gDone}/${totals.g}`)}
        {tabBtn("memory", "Bảng ghi nhớ", `${mDone}/${totals.m}`)}
      </div>

      {store.tab === "grammar" ? (
        <section className="space-y-4">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {GRAMMAR_LEVELS.map((l) => {
              const la = ACCENT[l.accent];
              const sel = l.id === level.id;
              const d = levelDone(l);
              return (
                <button
                  key={l.id}
                  type="button"
                  aria-pressed={sel}
                  onClick={() => {
                    patch({ lvl: l.id });
                    clearReveal();
                  }}
                  className={`rounded-2xl border-2 bg-white p-3 text-left transition active:scale-[.98] ${focusRing} ${
                    sel ? `${la.ring} shadow-md` : "border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <span className={`text-xs font-semibold ${la.text}`}>Cấp {l.rank}</span>
                  <span className="mt-0.5 block text-lg font-semibold leading-tight text-slate-950">{l.code}</span>
                  <span className="mt-1 block text-xs tabular-nums text-slate-500">
                    {d}/{l.topics.length} đã thuộc
                  </span>
                  <span className="mt-2 block">
                    <ProgressBar value={d} total={l.topics.length} barClass={la.bar} />
                  </span>
                </button>
              );
            })}
          </div>

          <div className={`rounded-3xl ${a.soft} p-5`}>
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-full ${a.solid} px-3 py-1 text-xs font-semibold text-white`}>Cấp {level.rank} – {level.rankName}</span>
              <span className="rounded-full bg-white/80 px-3 py-1 text-xs font-medium text-slate-600">{level.priority}</span>
            </div>
            <h2 className="mt-3 text-xl font-semibold text-slate-950">
              {level.code} – {level.name}
            </h2>
            <p className="mt-0.5 text-sm text-slate-600">{level.when}</p>
            <p className="mt-3 text-sm leading-6 text-slate-800">
              <span className="font-semibold">Mục tiêu: </span>
              {level.goal}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <Switch
              on={store.gHide}
              onChange={(v) => {
                patch({ gHide: v });
                clearReveal();
              }}
              label="Che công thức để tự kiểm tra"
            />
            <button
              type="button"
              onClick={() => {
                const all = level.topics.every((t) => store.k[t.id]);
                setStore((s) => {
                  const k = { ...s.k };
                  for (const t of level.topics) {
                    if (all) delete k[t.id];
                    else k[t.id] = true;
                  }
                  return { ...s, k };
                });
              }}
              className={`rounded-full px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-950 ${focusRing}`}
            >
              {level.topics.every((t) => store.k[t.id]) ? "Bỏ chọn cả cấp" : "Đánh dấu thuộc cả cấp"}
            </button>
          </div>

          <ol className="space-y-3">
            {level.topics.map((t, i) => (
              <TopicCard
                key={t.id}
                topic={t}
                index={i}
                level={level}
                done={Boolean(store.k[t.id])}
                hidden={store.gHide && !revealed.has(t.id)}
                onToggle={() => toggle(t.id)}
                onReveal={() => reveal(t.id)}
              />
            ))}
          </ol>
        </section>
      ) : (
        <section className="space-y-4">
          <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-sm text-slate-600">
              Thuộc bảng này trước khi học các cấu trúc dài. Che một cột, đoán, rồi chạm để kiểm tra.
            </p>
            <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Chế độ che">
              {hideBtn("none", "Hiện tất cả")}
              {hideBtn("vi", "Che nghĩa")}
              {hideBtn("en", "Che tiếng Anh")}
            </div>
          </div>
          {MEMORY_GROUPS.map((g) => (
            <MemoryCard key={g.id} group={g} known={store.k} hide={store.mHide} revealed={revealed} onToggle={toggle} onReveal={reveal} />
          ))}
        </section>
      )}

      <div className="pt-2 text-center">
        {confirmReset ? (
          <span className="inline-flex items-center gap-2 text-sm text-slate-600">
            Xóa toàn bộ dấu "đã thuộc"?
            <button
              type="button"
              onClick={() => {
                patch({ k: {} });
                setConfirmReset(false);
              }}
              className={`rounded-full bg-slate-950 px-3 py-1 font-medium text-white ${focusRing}`}
            >
              Xóa
            </button>
            <button type="button" onClick={() => setConfirmReset(false)} className={`rounded-full px-3 py-1 font-medium text-slate-600 hover:bg-slate-100 ${focusRing}`}>
              Hủy
            </button>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            disabled={gDone + mDone === 0}
            className={`rounded-full px-3 py-1.5 text-xs font-medium text-slate-400 hover:text-slate-700 disabled:pointer-events-none disabled:opacity-40 ${focusRing}`}
          >
            Đặt lại tiến độ
          </button>
        )}
      </div>
    </div>
  );
}

export function EnglishGrammar() {
  const { user, loading } = useAuth();
  const admin = useQuery<boolean>(`english-admin:${user?.id ?? "anon"}`, () =>
    user ? isCalendarAdmin() : Promise.resolve(false),
  );

  if (loading || (user && admin.status === "loading"))
    return <div className="mx-auto h-96 w-full max-w-md animate-pulse rounded-3xl bg-slate-100" />;
  if (!user || admin.status !== "success" || !admin.data) {
    return (
      <p className="mx-auto max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm">
        Tiện ích này chỉ dành cho admin.
      </p>
    );
  }
  return <GrammarBoard userId={user.id} />;
}
