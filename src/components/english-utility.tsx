"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type MouseEvent as ReactMouseEvent } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useQuery } from "@/hooks/use-query";
import { LEVELS, WORDS, type EnglishWord, type Level } from "@/lib/english-words";
import { EMPTY_ENGLISH_DATA, loadEnglishProgress, normalizeEnglishData, saveEnglishProgress, type EnglishData } from "@/services/english-service";
import { isCalendarAdmin } from "@/services/calendar-service";

type LevelFilter = "all" | Level;

const iconProps = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true, className: "h-5 w-5" } as const;

const ArrowLeft = () => (
  <svg {...iconProps}>
    <path d="m15 5-7 7 7 7" />
  </svg>
);
const ArrowRight = () => (
  <svg {...iconProps}>
    <path d="m9 5 7 7-7 7" />
  </svg>
);
const CheckIcon = () => (
  <svg {...iconProps}>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </svg>
);
const CrossIcon = () => (
  <svg {...iconProps}>
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);
const SpeakerIcon = () => (
  <svg {...iconProps}>
    <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" />
    <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
  </svg>
);
const PencilIcon = () => (
  <svg {...iconProps}>
    <path d="M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17z" />
    <path d="m14.5 7.5 3 3" />
  </svg>
);
const ShuffleIcon = () => (
  <svg {...iconProps}>
    <path d="M4 7h3.5c4 0 5 10 9 10H20M4 17h3.5c1.4 0 2.4-1 3.2-2.3M13.3 9.3C14 8 15 7 16.5 7H20" />
    <path d="m18 5 2 2-2 2M18 15l2 2-2 2" />
  </svg>
);

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(list: T[], seed: number): T[] {
  const rnd = mulberry32(seed);
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const a = out[i] as T;
    out[i] = out[j] as T;
    out[j] = a;
  }
  return out;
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

function readLocal(key: string): EnglishData {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? normalizeEnglishData(JSON.parse(raw)) : EMPTY_ENGLISH_DATA;
  } catch {
    return EMPTY_ENGLISH_DATA;
  }
}

function readLast(key: string): { l: LevelFilter; w: string } {
  try {
    const o = JSON.parse(window.localStorage.getItem(key) ?? "null") as { l?: string; w?: string } | null;
    const l = o?.l === "all" || (LEVELS as readonly string[]).includes(o?.l ?? "") ? (o?.l as LevelFilter) : "all";
    return { l, w: typeof o?.w === "string" ? o.w : "" };
  } catch {
    return { l: "all", w: "" };
  }
}

const round = "rounded-full";
const iconBtn = "grid h-10 w-10 place-items-center rounded-full border border-slate-200 bg-white text-slate-700 transition hover:border-slate-900 hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:cursor-not-allowed disabled:opacity-40";

function Deck({ userId }: { userId: string }) {
  const storeKey = `english-learning-v1:${userId}`;
  const lastKey = `${storeKey}:last`;

  const [data, setData] = useState<EnglishData>(() => readLocal(storeKey));
  const dataRef = useRef(data);
  const dirty = useRef(false);
  const timer = useRef<number | undefined>(undefined);

  const initial = useMemo(() => readLast(lastKey), [lastKey]);
  const [level, setLevel] = useState<LevelFilter>(initial.l);
  const [word, setWord] = useState(initial.w);
  const [onlyHard, setOnlyHard] = useState(false);
  const [seed, setSeed] = useState<number | null>(null);
  const [openFor, setOpenFor] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  const flush = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
    if (!dirty.current) return;
    dirty.current = false;
    void saveEnglishProgress(dataRef.current).catch(() => undefined);
  }, []);

  const update = useCallback(
    (fn: (d: EnglishData) => EnglishData) => {
      const next = { ...fn(dataRef.current), t: Date.now() };
      dataRef.current = next;
      dirty.current = true;
      setData(next);
      try {
        window.localStorage.setItem(storeKey, JSON.stringify(next));
      } catch {
        /* bộ nhớ trình duyệt đầy hoặc bị chặn */
      }
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(flush, 1200);
    },
    [flush, storeKey],
  );

  // Đồng bộ với máy chủ: bản nào mới hơn thì thắng. Lỗi / chưa tạo bảng thì chỉ dùng bản trên máy.
  useEffect(() => {
    let cancelled = false;
    loadEnglishProgress()
      .then((res) => {
        if (cancelled || !res.ok) return;
        const local = dataRef.current;
        if (res.data && res.data.t > local.t) {
          dataRef.current = res.data;
          setData(res.data);
          try {
            window.localStorage.setItem(storeKey, JSON.stringify(res.data));
          } catch {
            /* bỏ qua */
          }
        } else if (local.t > 0 && (!res.data || local.t > res.data.t)) {
          dirty.current = true;
          flush();
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [flush, storeKey]);

  useEffect(() => {
    const onHide = () => flush();
    window.addEventListener("pagehide", onHide);
    return () => {
      window.removeEventListener("pagehide", onHide);
      flush();
    };
  }, [flush]);

  const base = useMemo<EnglishWord[]>(() => (level === "all" ? WORDS : WORDS.filter((x) => x.l === level)), [level]);
  const deck = useMemo(() => {
    const list = onlyHard ? base.filter((x) => data.s[x.w] !== "k") : base;
    return seed === null ? list : shuffled(list, seed);
  }, [base, onlyHard, data.s, seed]);

  const found = deck.findIndex((x) => x.w === word);
  const idx = found >= 0 ? found : 0;
  const cur = deck[idx];
  useEffect(() => {
    if (!cur) return;
    try {
      window.localStorage.setItem(lastKey, JSON.stringify({ l: level, w: cur.w }));
    } catch {
      /* bỏ qua */
    }
  }, [cur, level, lastKey]);

  const known = useMemo(() => base.reduce((n, x) => (data.s[x.w] === "k" ? n + 1 : n), 0), [base, data.s]);
  const pct = base.length ? Math.round((known / base.length) * 100) : 0;

  const go = useCallback(
    (delta: number) => {
      if (!deck.length) return;
      const next = deck[(idx + delta + deck.length) % deck.length];
      if (next) setWord(next.w);
    },
    [deck, idx],
  );

  const mark = useCallback(
    (v: "k" | "h") => {
      if (!cur) return;
      const next = deck.length > 1 ? deck[(idx + 1) % deck.length] : undefined;
      update((d) => ({ ...d, s: { ...d.s, [cur.w]: v } }));
      if (next) setWord(next.w);
    },
    [cur, deck, idx, update],
  );

  const open = !!cur && openFor === cur.w;
  const toggleOpen = useCallback(() => {
    if (cur) setOpenFor((o) => (o === cur.w ? null : cur.w));
  }, [cur]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === " " && t?.tagName === "BUTTON") return;
      if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
      else if (e.key === "ArrowUp") mark("k");
      else if (e.key === "ArrowDown") mark("h");
      else if (e.key === " ") toggleOpen();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, mark, toggleOpen]);

  const jump = (e: FormEvent) => {
    e.preventDefault();
    const t = query.trim().toLowerCase();
    if (!t) return;
    const hit = WORDS.find((x) => x.w.toLowerCase() === t) ?? WORDS.find((x) => x.w.toLowerCase().startsWith(t));
    if (!hit) return;
    if (!deck.some((x) => x.w === hit.w)) {
      setLevel("all");
      setOnlyHard(false);
      setSeed(null);
    }
    setWord(hit.w);
    setQuery("");
  };

  const changeLevel = (l: LevelFilter) => {
    setLevel(l);
    setWord("");
  };

  const note = cur ? (data.n[cur.w] ?? "") : "";
  const status = cur ? data.s[cur.w] : undefined;
  const onCardClick = (e: ReactMouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button, input, a")) return;
    toggleOpen();
  };
  const setNote = (v: string) => {
    if (!cur) return;
    const w = cur.w;
    update((d) => {
      const n = { ...d.n };
      if (v) n[w] = v.slice(0, 300);
      else delete n[w];
      return { ...d, n };
    });
  };

  const pill = (active: boolean) => `${round} px-3.5 py-1.5 text-sm font-medium transition ${active ? "bg-black text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`;

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5">
      <div className="flex flex-wrap items-center gap-1.5">
        {(["all", ...LEVELS] as LevelFilter[]).map((l) => (
          <button key={l} type="button" onClick={() => changeLevel(l)} aria-pressed={level === l} className={pill(level === l)}>
            {l === "all" ? "Tất cả" : l}
          </button>
        ))}
        <span className="mx-1 hidden h-5 w-px bg-slate-200 sm:block" />
        <button type="button" onClick={() => setOnlyHard((v) => !v)} aria-pressed={onlyHard} className={pill(onlyHard)}>
          Chưa thuộc
        </button>
        <button
          type="button"
          onClick={() => setSeed((s) => (s === null ? Math.floor(Math.random() * 2 ** 31) : null))}
          aria-pressed={seed !== null}
          aria-label="Xáo trộn"
          title="Xáo trộn"
          className={`${pill(seed !== null)} grid place-items-center !px-2.5`}
        >
          <ShuffleIcon />
        </button>
      </div>

      <div>
        <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full rounded-full bg-black transition-all" style={{ width: `${pct}%` }} />
        </div>
        <div className="mt-1.5 flex items-center justify-between text-xs tabular-nums text-slate-500">
          <span>
            {known} / {base.length}
          </span>
          <span>{deck.length ? `${idx + 1} / ${deck.length}` : "0 / 0"}</span>
        </div>
      </div>

      {cur ? (
        <div
          onClick={onCardClick}
          className="relative flex min-h-[22rem] cursor-pointer select-none flex-col items-center justify-center rounded-3xl border border-slate-200 bg-white px-6 py-10 shadow-sm"
        >
          <span className="absolute left-5 top-5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">{cur.l}</span>
          <button type="button" onClick={() => speak(cur.w)} aria-label="Phát âm" title="Phát âm" className={`${iconBtn} absolute right-4 top-4 border-transparent`}>
            <SpeakerIcon />
          </button>
          {status && <span aria-hidden="true" className={`absolute right-[4.25rem] top-[1.6rem] h-2.5 w-2.5 rounded-full ${status === "k" ? "bg-emerald-500" : "bg-amber-500"}`} />}

          <h2 className="break-words px-2 text-center text-5xl font-semibold tracking-tight text-slate-950 sm:text-6xl">{cur.w}</h2>

          <div className="mt-8 flex h-12 w-full max-w-sm items-center justify-center">
            {open ? (
              <input
                autoFocus
                value={note}
                onChange={(e) => setNote(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === "Escape") {
                    e.preventDefault();
                    setOpenFor(null);
                  }
                }}
                maxLength={300}
                aria-label="Nghĩa"
                placeholder="Nghĩa"
                className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-center text-base text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-black focus:ring-4 focus:ring-black/10"
              />
            ) : (
              <button type="button" onClick={toggleOpen} aria-label="Nghĩa" title="Nghĩa" className="relative text-slate-400 transition hover:text-slate-900">
                <PencilIcon />
                {note && <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-black" />}
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid min-h-[22rem] place-items-center rounded-3xl border border-dashed border-slate-300 text-slate-500">
          <div className="text-center">
            <p className="text-lg font-medium text-slate-900">Đã thuộc hết</p>
            <button type="button" onClick={() => setOnlyHard(false)} className="mt-3 rounded-full bg-black px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-700">
              Học lại tất cả
            </button>
          </div>
        </div>
      )}

      <div className="flex items-center justify-center gap-3">
        <button type="button" onClick={() => go(-1)} disabled={!cur} aria-label="Từ trước" title="Từ trước (←)" className={iconBtn}>
          <ArrowLeft />
        </button>
        <button type="button" onClick={() => mark("h")} disabled={!cur} aria-label="Chưa thuộc" title="Chưa thuộc (↓)" className={`${iconBtn} !h-12 !w-12 hover:!border-amber-500 hover:!text-amber-600`}>
          <CrossIcon />
        </button>
        <button type="button" onClick={() => mark("k")} disabled={!cur} aria-label="Đã thuộc" title="Đã thuộc (↑)" className="grid h-12 w-12 place-items-center rounded-full bg-black text-white transition hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:cursor-not-allowed disabled:opacity-40">
          <CheckIcon />
        </button>
        <button type="button" onClick={() => go(1)} disabled={!cur} aria-label="Từ sau" title="Từ sau (→)" className={iconBtn}>
          <ArrowRight />
        </button>
      </div>

      <form onSubmit={jump} className="mx-auto max-w-xs">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Tìm từ"
          aria-label="Tìm từ"
          autoComplete="off"
          autoCapitalize="none"
          className="w-full rounded-full border border-slate-200 bg-white px-4 py-2 text-center text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-black focus:ring-4 focus:ring-black/10"
        />
      </form>
    </div>
  );
}

/** Học từ vựng bằng thẻ. Chỉ admin mới vào được. */
export function EnglishUtility() {
  const { user, loading } = useAuth();
  const admin = useQuery<boolean>(`english-admin:${user?.id ?? "anon"}`, () => (user ? isCalendarAdmin() : Promise.resolve(false)));

  if (loading || (user && admin.status === "loading")) return <div className="mx-auto h-96 w-full max-w-2xl animate-pulse rounded-3xl bg-slate-100" />;
  if (!user || admin.status !== "success" || !admin.data) {
    return <p className="mx-auto max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm">Tiện ích này chỉ dành cho admin.</p>;
  }
  return <Deck userId={user.id} />;
}
