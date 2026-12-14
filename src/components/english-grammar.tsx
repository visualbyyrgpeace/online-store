"use client";

import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useQuery } from "@/hooks/use-query";
import {
  GRAMMAR_LEVELS,
  MEMORY_GROUPS,
  type GrammarLevel,
  type GrammarTopic,
  type MemoryGroup,
} from "@/lib/english-grammar";
import { isCalendarAdmin } from "@/services/calendar-service";
import { SlidingTrack, tabCls } from "@/components/english-tabs";
import { CheckIcon, SpeakerIcon, TapIcon } from "@/components/utilities/tool-icons";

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

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-950";

function ProgressBar({ value, total }: { value: number; total: number }) {
  const pct = total ? Math.round((value / total) * 100) : 0;
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={value}>
      <div className="h-full rounded-full bg-slate-950 transition-all duration-500" style={{ width: `${pct}%` }} />
    </div>
  );
}

function SpeakBtn({ text, label }: { text: string; label: string }) {
  return (
    <button
      type="button"
      onClick={() => speak(text)}
      aria-label={label}
      className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-950 active:scale-95 ${focusRing}`}
    >
      <SpeakerIcon className="h-[18px] w-[18px]" />
    </button>
  );
}

function DoneBtn({ done, onClick, label }: { done: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={done}
      aria-label={label}
      title={done ? "Bỏ đánh dấu đã thuộc" : "Đánh dấu đã thuộc"}
      className={`grid h-9 w-9 shrink-0 place-items-center rounded-full border transition active:scale-95 ${focusRing} ${
        done
          ? "border-slate-950 bg-slate-950 text-white"
          : "border-slate-200 bg-white text-slate-300 hover:border-slate-950 hover:text-slate-950"
      }`}
    >
      <CheckIcon className="h-[18px] w-[18px]" />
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
      className={`inline-flex items-center gap-2.5 rounded-full py-1 pr-2 text-sm font-medium text-slate-700 ${focusRing}`}
    >
      <span className={`relative h-6 w-10 flex-none rounded-full transition ${on ? "bg-slate-950" : "bg-slate-300"}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white  transition-all ${on ? "left-[1.125rem]" : "left-0.5"}`} />
      </span>
      {label}
    </button>
  );
}

function TopicCard({
  topic,
  index,
  delay,
  done,
  hidden,
  onToggle,
  onReveal,
}: {
  topic: GrammarTopic;
  index: number;
  delay: number;
  done: boolean;
  hidden: boolean;
  onToggle: () => void;
  onReveal: () => void;
}) {
  return (
    <li style={{ animationDelay: `${delay}ms` }} className={`en-in rounded-3xl border border-slate-200 bg-white p-4 transition-opacity duration-300 sm:p-5 ${done ? "opacity-70" : ""}`}>
      <div className="flex items-center gap-3">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-slate-100 text-sm font-semibold tabular-nums text-slate-600">{index + 1}</span>
        <h3 className="min-w-0 flex-1 text-base font-semibold leading-snug text-slate-950">{topic.title}</h3>
        <DoneBtn done={done} onClick={onToggle} label={`Đã thuộc: ${topic.title}`} />
      </div>

      {hidden ? (
        <button
          type="button"
          onClick={onReveal}
          className={`en-in mt-3 flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300 px-4 py-6 text-sm font-medium text-slate-500 transition hover:border-slate-950 hover:text-slate-950 ${focusRing}`}
        >
          <TapIcon className="h-4 w-4" />
          Chạm để xem công thức
        </button>
      ) : (
        <div className="en-in mt-3 space-y-2">
          <pre className="whitespace-pre-wrap rounded-2xl bg-slate-50 px-4 py-3 font-mono text-[13px] leading-6 text-slate-900 sm:text-sm">{topic.f}</pre>
          <div className="flex items-start gap-1">
            <SpeakBtn text={topic.e} label={`Đọc câu ví dụ: ${topic.e}`} />
            <p className="min-w-0 pt-1.5 text-sm leading-6">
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
    <section className="rounded-3xl border border-slate-200 bg-white p-4 sm:p-5">
      <header className="mb-3">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="text-base font-semibold text-slate-950">{group.title}</h3>
          <span className="text-sm font-medium tabular-nums text-slate-500">
            {count}/{group.items.length}
          </span>
        </div>
        <p className="mt-0.5 text-sm text-slate-500">{group.hint}</p>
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
              className={`w-full rounded-xl bg-slate-100 px-3 py-1.5 text-left text-sm text-slate-500 transition hover:bg-slate-200 ${focusRing}`}
            >
              {label}
            </button>
          );
          return (
            <li key={id} className={`flex items-center gap-2 py-2 ${known[id] ? "opacity-60" : ""}`}>
              <SpeakBtn text={item.en} label={`Đọc: ${item.en}`} />
              <div className="grid min-w-0 flex-1 grid-cols-2 items-center gap-3">
                <div className="min-w-0 text-base font-semibold text-slate-950">{hideEn ? cover("Chạm để hiện", "en") : item.en}</div>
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

  const allDone = level.topics.every((t) => store.k[t.id]);

  const tabBtn = (t: Tab, label: string, sub: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={store.tab === t}
      onClick={() => {
        patch({ tab: t });
        clearReveal();
      }}
      className={tabCls(store.tab === t)}
    >
      {label}
      <span className="text-xs font-medium tabular-nums opacity-60">{sub}</span>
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
      className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold transition ${focusRing} ${
        store.mHide === h
          ? "border-slate-950 bg-slate-950 text-white"
          : "border-slate-200 bg-white text-slate-600 hover:border-slate-400 hover:text-slate-950"
      }`}
    >
      {label}
    </button>
  );

  const stat = (label: string, done: number, total: number) => (
    <div className="min-w-0 flex-1">
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-950">
        {done}
        <span className="text-base font-medium text-slate-400"> / {total}</span>
      </p>
      <div className="mt-2">
        <ProgressBar value={done} total={total} />
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <section aria-label="Tiến độ" className="rounded-3xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex gap-5">
          {stat("Công thức đã thuộc", gDone, totals.g)}
          <div className="w-px flex-none bg-slate-200" aria-hidden />
          {stat("Bảng ghi nhớ đã thuộc", mDone, totals.m)}
        </div>
        <p className="mt-3 text-xs text-slate-500">Tiến độ được lưu trên thiết bị này.</p>
      </section>

      <SlidingTrack role="tablist" count={2} index={store.tab === "memory" ? 1 : 0}>
        {tabBtn("grammar", "Công thức", `${gDone}/${totals.g}`)}
        {tabBtn("memory", "Bảng ghi nhớ", `${mDone}/${totals.m}`)}
      </SlidingTrack>

      {store.tab === "grammar" ? (
        <section key="grammar" className="en-in space-y-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="Cấp độ">
            {GRAMMAR_LEVELS.map((l) => {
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
                  className={`rounded-2xl border bg-white p-3 text-left transition active:scale-[.98] ${focusRing} ${
                    sel ? "border-slate-950 ring-1 ring-slate-950" : "border-slate-200 hover:border-slate-400"
                  }`}
                >
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="text-lg font-semibold leading-tight text-slate-950">{l.code}</span>
                    <span className="text-xs tabular-nums text-slate-500">
                      {d}/{l.topics.length}
                    </span>
                  </span>
                  <span className="mt-2 block">
                    <ProgressBar value={d} total={l.topics.length} />
                  </span>
                </button>
              );
            })}
          </div>

          <div key={level.id} className="en-in rounded-3xl border border-slate-200 bg-slate-50 p-4 sm:p-5">
            <p className="text-xs font-semibold text-slate-500">
              Cấp {level.rank}: {level.rankName} · {level.priority}
            </p>
            <h2 className="mt-1.5 text-xl font-semibold text-slate-950">
              {level.code} – {level.name}
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">{level.when}</p>
            <p className="mt-3 text-sm leading-6 text-slate-800">
              <span className="font-semibold">Mục tiêu: </span>
              {level.goal}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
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
                setStore((s) => {
                  const k = { ...s.k };
                  for (const t of level.topics) {
                    if (allDone) delete k[t.id];
                    else k[t.id] = true;
                  }
                  return { ...s, k };
                });
              }}
              className={`rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-sm font-semibold text-slate-700 transition hover:border-slate-950 hover:text-slate-950 ${focusRing}`}
            >
              {allDone ? "Bỏ chọn cả cấp" : "Đánh dấu thuộc cả cấp"}
            </button>
          </div>

          <ol key={level.id} className="space-y-3">
            {level.topics.map((t, i) => (
              <TopicCard
                key={t.id}
                topic={t}
                index={i}
                delay={Math.min(i, 8) * 40}
                done={Boolean(store.k[t.id])}
                hidden={store.gHide && !revealed.has(t.id)}
                onToggle={() => toggle(t.id)}
                onReveal={() => reveal(t.id)}
              />
            ))}
          </ol>
        </section>
      ) : (
        <section key="memory" className="en-in space-y-4">
          <div className="rounded-3xl border border-slate-200 bg-white p-4 sm:p-5">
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
          <span className="inline-flex flex-wrap items-center justify-center gap-2 text-sm text-slate-600">
            Xóa toàn bộ dấu “đã thuộc”?
            <button
              type="button"
              onClick={() => {
                patch({ k: {} });
                setConfirmReset(false);
              }}
              className={`rounded-full bg-slate-950 px-3.5 py-1.5 font-semibold text-white transition hover:bg-slate-800 ${focusRing}`}
            >
              Xóa
            </button>
            <button type="button" onClick={() => setConfirmReset(false)} className={`rounded-full px-3.5 py-1.5 font-semibold text-slate-600 hover:bg-slate-100 ${focusRing}`}>
              Hủy
            </button>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            disabled={gDone + mDone === 0}
            className={`rounded-full px-3 py-1.5 text-sm font-medium text-slate-500 hover:text-slate-950 disabled:pointer-events-none disabled:opacity-40 ${focusRing}`}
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
      <p className="mx-auto max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 ">
        Tiện ích này chỉ dành cho admin.
      </p>
    );
  }
  return <GrammarBoard userId={user.id} />;
}
