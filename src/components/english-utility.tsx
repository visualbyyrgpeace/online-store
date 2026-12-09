"use client";

import { createPortal } from "react-dom";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react";
import { useAuth } from "@/hooks/use-auth";
import { useQuery } from "@/hooks/use-query";
import {
  DETAILS,
  LEVELS,
  WORDS,
  type EnglishWord,
  type Level,
} from "@/lib/english-words";
import {
  EMPTY_ENGLISH_DATA,
  loadEnglishProgress,
  normalizeEnglishData,
  saveEnglishProgress,
  type EnglishData,
} from "@/services/english-service";
import { isCalendarAdmin } from "@/services/calendar-service";

type LevelFilter = "all" | Level;

function Ico({
  children,
  className = "h-[18px] w-[18px]",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`flex-none ${className}`}
    >
      {children}
    </svg>
  );
}

const ArrowLeft = () => (
  <Ico>
    <path d="m15 5-7 7 7 7" />
  </Ico>
);
const ArrowRight = () => (
  <Ico>
    <path d="m9 5 7 7-7 7" />
  </Ico>
);
const CheckIcon = ({ className }: { className?: string }) => (
  <Ico className={className}>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </Ico>
);
const CrossIcon = ({ className }: { className?: string }) => (
  <Ico className={className}>
    <path d="M6 6l12 12M18 6 6 18" />
  </Ico>
);
const SpeakerIcon = () => (
  <Ico>
    <path d="M11 5 6 9H3v6h3l5 4z" />
    <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
  </Ico>
);
const PencilIcon = () => (
  <Ico>
    <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z" />
    <path d="m13.5 6.5 4 4" />
  </Ico>
);
const PhoneticIcon = () => (
  <Ico>
    <path d="M10 4 7 20M17 4l-3 16" />
  </Ico>
);
const NoteIcon = () => (
  <Ico>
    <path d="M5 7h14M5 12h14M5 17h9" />
  </Ico>
);
const ShuffleIcon = () => (
  <Ico>
    <path d="M3 7h3.5c5 0 5 10 10 10H21M3 17h3.5c1.6 0 2.8-.7 3.7-1.8M21 7h-4.5c-1.6 0-2.8.7-3.7 1.8" />
    <path d="m18.5 4.5 2.5 2.5-2.5 2.5M18.5 14.5l2.5 2.5-2.5 2.5" />
  </Ico>
);
const SearchIcon = () => (
  <Ico>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m16 16 4.5 4.5" />
  </Ico>
);
const TapIcon = () => (
  <Ico>
    <path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V11m0-1.5a1.5 1.5 0 0 1 3 0V12m0-1a1.5 1.5 0 0 1 3 0v4.5a6 6 0 0 1-6 6h-1a6 6 0 0 1-5-2.7L4 14.5a1.5 1.5 0 0 1 2.4-1.7L9 15" />
  </Ico>
);
const CopyIcon = () => (
  <Ico>
    <rect x="9" y="9" width="11" height="11" rx="2.5" />
    <path d="M5 15V6.5A2.5 2.5 0 0 1 7.5 4H15" />
  </Ico>
);
const PipIcon = () => (
  <Ico>
    <rect x="3" y="5" width="18" height="14" rx="2.5" />
    <rect x="12" y="11.5" width="6.5" height="4.5" rx="1" />
  </Ico>
);
const PlusIcon = () => (
  <Ico>
    <path d="M12 5v14M5 12h14" />
  </Ico>
);
const TrashIcon = () => (
  <Ico className="h-4 w-4">
    <path d="M5 7h14M10 7V4.5h4V7M7 7l.8 12.5h8.4L17 7" />
  </Ico>
);
const BookIcon = () => (
  <Ico className="h-[34px] w-[34px]">
    <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z" />
    <path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5" />
  </Ico>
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
  const voice = window.speechSynthesis
    .getVoices()
    .find((v) => v.lang === "en-US");
  if (voice) u.voice = voice;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(u);
}

async function copyText(text: string, win: Window = window): Promise<boolean> {
  try {
    await win.navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const doc = win.document;
      const ta = doc.createElement("textarea");
      ta.value = text;
      ta.style.cssText = "position:fixed;opacity:0;top:0;left:0";
      doc.body.appendChild(ta);
      ta.select();
      const ok = doc.execCommand("copy");
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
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
    const o = JSON.parse(window.localStorage.getItem(key) ?? "null") as {
      l?: string;
      w?: string;
    } | null;
    const l =
      o?.l === "all" || (LEVELS as readonly string[]).includes(o?.l ?? "")
        ? (o?.l as LevelFilter)
        : "all";
    return { l, w: typeof o?.w === "string" ? o.w : "" };
  } catch {
    return { l: "all", w: "" };
  }
}

type DeckView = "learning" | "known";

function readView(key: string): DeckView {
  try {
    return window.localStorage.getItem(key) === "known" ? "known" : "learning";
  } catch {
    return "learning";
  }
}

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-950";
const ctlBtn = `grid place-items-center rounded-full text-slate-500 transition-all duration-200 ease-[cubic-bezier(.3,1.5,.5,1)] hover:scale-110 hover:text-slate-950 active:scale-90 disabled:pointer-events-none disabled:opacity-40 ${focusRing}`;

/** Hiệu ứng chấm tròn bay ra khi bấm "Đã thuộc". */
function burst(host: HTMLElement | null) {
  if (!host) return;
  const r = host.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  const cols = ["#888", "#bbb", "#666", "#ddd", "#999"];
  for (let n = 0; n < 22; n++) {
    const p = host.ownerDocument.createElement("i");
    const a = Math.random() * Math.PI * 2;
    const d = 80 + Math.random() * 120;
    p.className = "fc-pc";
    p.style.cssText = `left:${cx}px;top:${cy}px;background:${cols[n % cols.length]};--x:${Math.cos(a) * d}px;--y:${Math.sin(a) * d}px`;
    host.ownerDocument.body.appendChild(p);
    window.setTimeout(() => p.remove(), 950);
  }
}

const MAX_SENTENCES = 20;
const MAX_SENTENCE_LEN = 300;

/** Câu có chứa từ đang học không (chấp nhận đuôi -s/-ed/-ing...; từ rất ngắn thì phải khớp nguyên từ). */
function hasWord(sentence: string, word: string): boolean {
  const w = word.trim().toLowerCase();
  if (!w) return true;
  const esc = w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const tail = w.length <= 2 ? "([^a-z]|$)" : "";
  return new RegExp(`(^|[^a-z])${esc}${tail}`, "i").test(sentence);
}

/** Viết câu với từ đang xem. Chỉ từ đã thuộc mới được viết; câu được lưu theo từng từ và đồng bộ lên tài khoản. */
function SentencePanel({
  word,
  known,
  sentences,
  onChange,
}: {
  word: string;
  known: boolean;
  sentences: string[];
  onChange: (next: string[]) => void;
}) {
  const [draft, setDraft] = useState("");
  const [editAt, setEditAt] = useState<number | null>(null);
  const [editText, setEditText] = useState("");

  if (!known) {
    return (
      <section
        aria-label="Viết câu"
        className="rounded-3xl border border-dashed border-slate-200 bg-white p-4 text-center text-xs text-slate-500"
      >
        Đánh dấu <b className="text-slate-950">Đã thuộc</b> để viết câu với từ
        “{word}”.
        {sentences.length > 0 && (
          <span> Bạn đã có {sentences.length} câu cho từ này.</span>
        )}
      </section>
    );
  }

  const full = sentences.length >= MAX_SENTENCES;
  const text = draft.trim();
  const missing = text !== "" && !hasWord(text, word);
  const add = () => {
    if (!text || full) return;
    onChange([...sentences, text.slice(0, MAX_SENTENCE_LEN)]);
    setDraft("");
  };
  const saveEdit = () => {
    if (editAt === null) return;
    const v = editText.trim().slice(0, MAX_SENTENCE_LEN);
    const next = sentences.slice();
    if (v) next[editAt] = v;
    else next.splice(editAt, 1);
    onChange(next);
    setEditAt(null);
  };

  return (
    <section
      aria-label="Viết câu"
      className="rounded-3xl border border-slate-200 bg-white p-4"
    >
      <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
        <span className="text-slate-950">Viết câu với “{word}”</span>
        <span className="tabular-nums">
          {sentences.length} / {MAX_SENTENCES} câu
        </span>
      </div>

      {sentences.length > 0 && (
        <ul className="mt-3 flex flex-col gap-1.5">
          {sentences.map((st, i) => (
            <li
              key={`${i}:${st}`}
              className="group flex items-start gap-2 rounded-2xl bg-slate-50 px-3 py-2 text-sm text-slate-950"
            >
              {editAt === i ? (
                <input
                  autoFocus
                  value={editText}
                  maxLength={MAX_SENTENCE_LEN}
                  aria-label="Sửa câu"
                  onChange={(e) => setEditText(e.target.value)}
                  onBlur={saveEdit}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") e.currentTarget.blur();
                    else if (e.key === "Escape") {
                      setEditText(st);
                      setEditAt(null);
                    }
                  }}
                  className="min-w-0 flex-1 border-0 border-b border-slate-950 bg-transparent py-0.5 text-sm outline-none"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setEditAt(i);
                    setEditText(st);
                  }}
                  title="Bấm để sửa câu"
                  className={`min-w-0 flex-1 break-words rounded text-left leading-[1.45] ${focusRing}`}
                >
                  {st}
                </button>
              )}
              <button
                type="button"
                onClick={() => speak(st)}
                aria-label="Đọc câu"
                title="Đọc câu"
                className={`grid h-6 w-6 flex-none place-items-center rounded-full text-slate-400 transition hover:bg-slate-200 hover:text-slate-950 ${focusRing}`}
              >
                <SpeakerIcon />
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setEditAt(null);
                  onChange(sentences.filter((_, j) => j !== i));
                }}
                aria-label="Xóa câu"
                title="Xóa câu"
                className={`grid h-6 w-6 flex-none place-items-center rounded-full text-slate-400 transition hover:bg-slate-200 hover:text-red-600 ${focusRing}`}
              >
                <TrashIcon />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-3 flex items-center gap-2">
        <input
          value={draft}
          maxLength={MAX_SENTENCE_LEN}
          disabled={full}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          placeholder={
            full ? "Đã đủ số câu cho từ này" : `Viết một câu có từ “${word}”`
          }
          aria-label={`Viết câu với từ ${word}`}
          autoComplete="off"
          className="h-10 min-w-0 flex-1 rounded-full border border-slate-200 bg-white px-4 text-sm text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-slate-950 focus:ring-4 focus:ring-black/10 disabled:opacity-50"
        />
        <button
          type="button"
          onClick={add}
          disabled={!text || full}
          aria-label="Thêm câu"
          title="Thêm câu (Enter)"
          className={`grid h-10 w-10 flex-none place-items-center rounded-full bg-black text-white transition hover:bg-slate-700 disabled:pointer-events-none disabled:opacity-40 ${focusRing}`}
        >
          <PlusIcon />
        </button>
      </div>
      {missing && (
        <p className="mt-1.5 px-2 text-[11px] text-amber-600">
          Câu chưa có từ “{word}” (nếu là dạng chia khác thì vẫn lưu được).
        </p>
      )}
    </section>
  );
}

function Deck({ userId }: { userId: string }) {
  const storeKey = `english-learning-v1:${userId}`;
  const lastKey = `${storeKey}:last`;

  const [data, setData] = useState<EnglishData>(() => readLocal(storeKey));
  const dataRef = useRef(data);
  const dirty = useRef(false);
  const synced = useRef(false); // chỉ ghi vị trí sau khi đã đọc xong bản trên máy chủ, tránh đè mất vị trí từ thiết bị khác
  const [ready, setReady] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  const initial = useMemo(() => readLast(lastKey), [lastKey]);
  const [level, setLevel] = useState<LevelFilter>(initial.l);
  const [word, setWord] = useState(initial.w);
  // Mặc định chỉ hiện từ chưa thuộc; từ đã thuộc nằm riêng ở mục "Đã thuộc" và được nhớ lại cho lần sau.
  const viewKey = `${storeKey}:view`;
  const [view, setViewState] = useState<DeckView>(() => readView(viewKey));
  const known_view = view === "known";
  const setView = (v: DeckView) => {
    setViewState(v);
    try {
      window.localStorage.setItem(viewKey, v);
    } catch {
      /* bỏ qua */
    }
    setWord("");
    setDir(1);
  };
  const [seed, setSeed] = useState<number | null>(null);
  const [flipFor, setFlipFor] = useState<string | null>(null);
  const [editFor, setEditFor] = useState<{
    w: string;
    f: "m" | "p" | "g";
  } | null>(null);
  const [query, setQuery] = useState("");
  const [dir, setDir] = useState<1 | -1 | 0>(0);
  const [fx, setFx] = useState<{ k: "ok" | "no"; n: number } | null>(null);
  const [spin, setSpin] = useState(0);
  const [talk, setTalk] = useState(0);
  const [showStats, setShowStats] = useState(false);
  const [pipWin, setPipWin] = useState<Window | null>(null);
  const [pipMsg, setPipMsg] = useState("");

  const [copied, setCopied] = useState<"ok" | "err" | null>(null);
  const copyTimer = useRef<number | undefined>(undefined);
  const stageRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const pipRef = useRef<Window | null>(null);
  const busy = useRef(false);
  const advance = useRef<number | undefined>(undefined);

  useEffect(() => {
    pipRef.current = pipWin;
  }, [pipWin]);

  const closePip = useCallback(() => {
    setPipWin((w) => {
      try {
        w?.close();
      } catch {
        /* bỏ qua */
      }
      return null;
    });
  }, []);

  // Thu nhỏ thẻ học thành cửa sổ nổi luôn nằm trên cùng (Document Picture-in-Picture, Chrome/Edge 116+).
  const openPip = useCallback(async () => {
    const api = (
      window as unknown as {
        documentPictureInPicture?: {
          requestWindow(o?: {
            width?: number;
            height?: number;
          }): Promise<Window>;
        };
      }
    ).documentPictureInPicture;
    if (!api) {
      setPipMsg(
        "Trình duyệt này chưa hỗ trợ cửa sổ nổi. Hãy dùng Chrome hoặc Edge bản mới trên máy tính.",
      );
      return;
    }
    try {
      const w = await api.requestWindow({ width: 400, height: 620 });
      for (const el of Array.from(
        document.querySelectorAll<HTMLElement>('link[rel="stylesheet"], style'),
      )) {
        if (el instanceof HTMLLinkElement) {
          const l = w.document.createElement("link");
          l.rel = "stylesheet";
          l.href = el.href;
          w.document.head.appendChild(l);
        } else w.document.head.appendChild(el.cloneNode(true));
      }
      const hide = w.document.createElement("style");
      hide.textContent =
        "html,body{overflow-x:hidden;overflow-y:auto;scrollbar-width:none;-ms-overflow-style:none}html::-webkit-scrollbar,body::-webkit-scrollbar{display:none}";
      w.document.head.appendChild(hide);
      w.document.documentElement.className = document.documentElement.className;
      w.document.body.className = "bg-white p-3 font-sans antialiased";
      w.addEventListener("pagehide", () => setPipWin(null));
      setPipMsg("");
      setPipWin(w);
    } catch {
      setPipMsg("Không mở được cửa sổ nổi.");
    }
  }, []);

  useEffect(
    () => () => {
      try {
        pipRef.current?.close();
      } catch {
        /* bỏ qua */
      }
    },
    [],
  );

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
        if (cancelled) return;
        synced.current = true;
        setReady(true);
        if (!res.ok) return;
        const local = dataRef.current;
        if (res.data && res.data.t > local.t) {
          dataRef.current = res.data;
          setData(res.data);
          try {
            window.localStorage.setItem(storeKey, JSON.stringify(res.data));
          } catch {
            /* bỏ qua */
          }
          // Mở lại đúng chỗ đã học trên thiết bị khác.
          const pos = res.data.pos;
          if (
            pos &&
            (pos.l === "all" || (LEVELS as readonly string[]).includes(pos.l))
          ) {
            setLevel(pos.l as LevelFilter);
            setWord(pos.w);
            setDir(0);
          }
        } else if (local.t > 0 && (!res.data || local.t > res.data.t)) {
          dirty.current = true;
          flush();
        }
      })
      .catch(() => {
        if (cancelled) return;
        synced.current = true;
        setReady(true);
      });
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

  const base = useMemo<EnglishWord[]>(
    () => (level === "all" ? WORDS : WORDS.filter((x) => x.l === level)),
    [level],
  );
  const q = query.trim().toLowerCase();
  const deck = useMemo(() => {
    // Đang tìm từ thì tìm trong tất cả; không thì chỉ hiện đúng nhóm đang chọn.
    let list = q
      ? base
      : base.filter((x) => (data.s[x.w] === "k") === known_view);
    if (q)
      list = list.filter(
        (x) =>
          x.w.toLowerCase().includes(q) ||
          (data.n[x.w] ?? DETAILS[x.w]?.m ?? "").toLowerCase().includes(q),
      );
    return seed === null ? list : shuffled(list, seed);
  }, [base, known_view, data.s, data.n, seed, q]);

  const found = deck.findIndex((x) => x.w === word);
  const idx = found >= 0 ? found : 0;
  const cur = deck[idx];
  useEffect(() => {
    if (!cur) return;
    try {
      window.localStorage.setItem(
        lastKey,
        JSON.stringify({ l: level, w: cur.w }),
      );
    } catch {
      /* bỏ qua */
    }
    // Ghi vị trí lên tài khoản (chỉ khi đổi thật sự) để thiết bị khác học tiếp đúng chỗ này.
    const p = dataRef.current.pos;
    if (ready && synced.current && !q && (!p || p.l !== level || p.w !== cur.w))
      update((d) => ({ ...d, pos: { l: level, w: cur.w } }));
  }, [cur, level, lastKey, q, update, ready]);

  const known = useMemo(
    () => base.reduce((n, x) => (data.s[x.w] === "k" ? n + 1 : n), 0),
    [base, data.s],
  );
  const left = base.length - known;
  const pct = base.length ? Math.round((known / base.length) * 100) : 0;

  // Thống kê toàn bộ từ vựng (không phụ thuộc bộ lọc đang chọn).
  const stats = useMemo(() => {
    const rows = LEVELS.map((l) => ({ l, total: 0, known: 0 }));
    for (const x of WORDS) {
      const r = rows[LEVELS.indexOf(x.l)];
      if (!r) continue;
      r.total += 1;
      if (data.s[x.w] === "k") r.known += 1;
    }
    const total = WORDS.length;
    const done = rows.reduce((n, r) => n + r.known, 0);
    return {
      rows,
      total,
      done,
      left: total - done,
      pct: total ? Math.round((done / total) * 100) : 0,
    };
  }, [data.s]);

  // Số từ đã viết câu và tổng số câu (chỉ tính từ có trong bộ từ).
  const sentStats = useMemo(() => {
    const lens = WORDS.map((x) => data.e[x.w]?.length ?? 0);
    return {
      words: lens.filter((n) => n > 0).length,
      total: lens.reduce((a, n) => a + n, 0),
    };
  }, [data.e]);

  const go = useCallback(
    (delta: number) => {
      if (!deck.length || busy.current) return;
      const next = deck[(idx + delta + deck.length) % deck.length];
      setDir(delta < 0 ? -1 : 1);
      if (next) setWord(next.w);
    },
    [deck, idx],
  );

  useEffect(
    () => () => {
      window.clearTimeout(advance.current);
      window.clearTimeout(copyTimer.current);
    },
    [],
  );

  const mark = useCallback(
    (v: "k" | "h") => {
      if (!cur || busy.current) return;
      busy.current = true;
      const next = deck.length > 1 ? deck[(idx + 1) % deck.length] : undefined;
      const apply = () => update((d) => ({ ...d, s: { ...d.s, [cur.w]: v } }));
      setFx((f) => ({ k: v === "k" ? "ok" : "no", n: (f?.n ?? 0) + 1 }));
      if (v === "k") burst(stageRef.current);
      else
        cardRef.current?.animate(
          [
            { translate: "0" },
            { translate: "-8px" },
            { translate: "8px" },
            { translate: "-5px" },
            { translate: "0" },
          ],
          { duration: 350 },
        );
      // Từ vừa đổi trạng thái sẽ chuyển sang nhóm còn lại, nên chờ hiệu ứng xong mới cập nhật.
      advance.current = window.setTimeout(() => {
        apply();
        setDir(1);
        if (next) setWord(next.w);
        busy.current = false;
      }, 520);
    },
    [cur, deck, idx, update],
  );

  const flipped = !!cur && flipFor === cur.w;
  const editing = cur && editFor?.w === cur.w ? editFor.f : null;
  const toggleFlip = useCallback(() => {
    if (cur) setFlipFor((o) => (o === cur.w ? null : cur.w));
  }, [cur]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (
        t &&
        (t.tagName === "INPUT" ||
          t.tagName === "TEXTAREA" ||
          t.isContentEditable)
      )
        return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === " " && t?.tagName === "BUTTON") return;
      if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
      else if (e.key === "ArrowUp") mark("k");
      else if (e.key === "ArrowDown") mark("h");
      else if (e.key === " ") toggleFlip();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    pipWin?.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      pipWin?.removeEventListener("keydown", onKey);
    };
  }, [go, mark, toggleFlip, pipWin]);

  const changeLevel = (l: LevelFilter) => {
    setLevel(l);
    setWord("");
    setDir(1);
  };

  const detail = cur ? DETAILS[cur.w] : undefined;
  const meaning = cur ? (data.n[cur.w] ?? detail?.m ?? "") : "";
  const phonetic = cur ? (data.p[cur.w] ?? detail?.p ?? "") : "";
  const explain = cur ? (data.g[cur.w] ?? "") : "";
  const onCardClick = (e: ReactMouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button, input, a")) return;
    toggleFlip();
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
  const setPhon = (v: string) => {
    if (!cur) return;
    const w = cur.w;
    update((d) => {
      const p = { ...d.p };
      if (v) p[w] = v.slice(0, 100);
      else delete p[w];
      return { ...d, p };
    });
  };
  const setExplain = (v: string) => {
    if (!cur) return;
    const w = cur.w;
    update((d) => {
      const g = { ...d.g };
      if (v) g[w] = v.slice(0, 300);
      else delete g[w];
      return { ...d, g };
    });
  };
  const setSentences = (list: string[]) => {
    if (!cur) return;
    const w = cur.w;
    update((d) => {
      const e = { ...d.e };
      if (list.length) e[w] = list.slice(0, 20);
      else delete e[w];
      return { ...d, e };
    });
  };
  const copyIt = async () => {
    if (!cur) return;
    const ok = await copyText(cur.w, pipWin ?? window);
    setCopied(ok ? "ok" : "err");
    window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => setCopied(null), 1500);
  };
  const sayIt = () => {
    if (!cur) return;
    speak(cur.w);
    setTalk((n) => n + 1);
  };

  const chip = (on: boolean) =>
    `flex items-center gap-1.5 whitespace-nowrap rounded-full border bg-white px-3 py-1.5 text-[13px] font-semibold transition-all duration-300 ease-[cubic-bezier(.3,1.4,.5,1)] ${focusRing} ${
      on
        ? "scale-105 border-slate-950 text-slate-950 shadow-[0_6px_14px_-8px_rgba(0,0,0,.35)]"
        : "border-slate-200 text-slate-500 hover:-translate-y-0.5 hover:text-slate-950"
    }`;
  const tag =
    "absolute left-4 top-4 rounded-full bg-black/10 px-2.5 py-0.5 text-xs font-bold text-slate-950";

  const content = (
    <div className="mx-auto flex w-full max-w-md flex-col gap-4">
      <label className="flex h-[42px] w-full items-center gap-2 rounded-full border border-slate-200 bg-white px-4 text-slate-500 transition focus-within:border-slate-950 focus-within:ring-4 focus-within:ring-black/10">
        <SearchIcon />
        <input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setWord("");
            setDir(1);
          }}
          placeholder="Tìm từ"
          aria-label="Tìm từ"
          autoComplete="off"
          autoCapitalize="none"
          className="min-w-0 flex-1 border-0 bg-transparent text-sm text-slate-950 outline-none placeholder:text-slate-400"
        />
      </label>

      <div className="flex flex-wrap gap-1.5 p-0.5">
        {([...["all", ...LEVELS]] as LevelFilter[]).map((l) => (
          <button
            key={l}
            type="button"
            onClick={() => changeLevel(l)}
            aria-pressed={level === l}
            className={chip(level === l)}
          >
            {l === "all" ? "Tất cả" : l}
          </button>
        ))}
        <span className="mx-0.5 my-1 w-px flex-none bg-slate-200" />
        <button
          type="button"
          onClick={() => setView("learning")}
          aria-pressed={!known_view}
          className={chip(!known_view)}
        >
          Chưa thuộc
          <span className="tabular-nums opacity-60">{left}</span>
        </button>
        <button
          type="button"
          onClick={() => setView("known")}
          aria-pressed={known_view}
          className={chip(known_view)}
        >
          Đã thuộc
          <span className="tabular-nums opacity-60">{known}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setSeed((x) =>
              x === null ? Math.floor(Math.random() * 2 ** 31) : null,
            );
            setSpin((n) => n + 1);
            setWord("");
            setDir(1);
          }}
          aria-pressed={seed !== null}
          aria-label="Trộn từ"
          title="Trộn từ"
          className={chip(seed !== null)}
        >
          <span
            key={spin}
            className={`grid place-items-center ${spin ? "spin-once" : ""}`}
          >
            <ShuffleIcon />
          </span>
        </button>
        <button
          type="button"
          onClick={() => (pipWin ? closePip() : void openPip())}
          aria-pressed={!!pipWin}
          aria-label={pipWin ? "Phóng to" : "Thu nhỏ"}
          title={pipWin ? "Đưa thẻ về trang" : "Thu nhỏ thành cửa sổ nổi"}
          className={chip(!!pipWin)}
        >
          <PipIcon />
        </button>
      </div>

      <button
        type="button"
        onClick={() => setShowStats((v) => !v)}
        aria-expanded={showStats}
        title={showStats ? "Ẩn thống kê" : "Xem thống kê"}
        className={`-my-2 flex w-full cursor-pointer items-center gap-2.5 rounded-full py-2 text-left text-xs font-semibold text-slate-500 ${focusRing}`}
      >
        <span className="tabular-nums" title="Đã thuộc / tổng số từ đang chọn">
          <b className="text-slate-950">{known}</b> / {base.length}
        </span>
        <div className="fc-bar relative h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200">
          <i
            className="absolute inset-y-0 left-0 overflow-hidden rounded-full bg-slate-950 transition-[width] duration-700 ease-[cubic-bezier(.3,1.3,.4,1)]"
            style={{ width: `${pct}%` }}
          />
        </div>
        <span
          className="tabular-nums"
          title={
            q
              ? "Vị trí trong kết quả tìm"
              : known_view
                ? "Vị trí trong nhóm Đã thuộc"
                : "Vị trí trong nhóm Chưa thuộc"
          }
        >
          <b className="text-slate-950">{deck.length ? idx + 1 : 0}</b> /{" "}
          {deck.length}
        </span>
      </button>

      <div className="fc-stage" ref={stageRef}>
        {cur ? (
          <>
            <div
              key={cur.w}
              ref={cardRef}
              onClick={onCardClick}
              className={`fc-card select-none ${flipped ? "flip" : ""} ${dir > 0 ? "in-r" : dir < 0 ? "in-l" : ""}`}
            >
              <div className="fc-face">
                <span className={`${tag} flex items-center gap-1`}>
                  {cur.l}
                  {q && data.s[cur.w] === "k" && (
                    <CheckIcon className="h-3 w-3" />
                  )}
                </span>
                <button
                  type="button"
                  onClick={copyIt}
                  aria-label="Sao chép từ"
                  title={
                    copied === "ok"
                      ? "Đã sao chép"
                      : copied === "err"
                        ? "Không sao chép được"
                        : "Sao chép từ"
                  }
                  className={`absolute right-12 top-2.5 z-[2] grid h-9 w-9 place-items-center rounded-full transition hover:bg-slate-100 hover:text-slate-950 ${copied === "ok" ? "text-emerald-600" : "text-slate-500"} ${focusRing}`}
                >
                  {copied === "ok" ? <CheckIcon /> : <CopyIcon />}
                </button>
                <button
                  key={talk}
                  type="button"
                  onClick={sayIt}
                  aria-label="Phát âm"
                  title="Phát âm"
                  className={`fc-speak absolute right-2.5 top-2.5 z-[2] grid h-9 w-9 place-items-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-950 ${talk ? "talk" : ""} ${focusRing}`}
                >
                  <SpeakerIcon />
                </button>
                <h2 className="break-words text-[clamp(40px,12vw,58px)] font-bold leading-[1.05] tracking-[-0.035em] text-slate-950">
                  {cur.w}
                </h2>
                {phonetic && (
                  <p className="mt-2.5 text-[15px] text-slate-500">
                    {phonetic}
                  </p>
                )}
                <div className="fc-hint">
                  <TapIcon />
                  Chạm để lật
                </div>
              </div>
              <div className="fc-face fc-back">
                <span className={tag}>{cur.l}</span>
                {!editing && (
                  <div className="absolute right-2.5 top-2.5 z-[2] flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => setEditFor({ w: cur.w, f: "m" })}
                      aria-label={meaning ? "Sửa nghĩa" : "Thêm nghĩa"}
                      title={meaning ? "Sửa nghĩa" : "Thêm nghĩa"}
                      className={`grid h-8 w-8 place-items-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-950 ${focusRing}`}
                    >
                      <PencilIcon />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditFor({ w: cur.w, f: "p" })}
                      aria-label={phonetic ? "Sửa phiên âm" : "Thêm phiên âm"}
                      title={phonetic ? "Sửa phiên âm" : "Thêm phiên âm"}
                      className={`grid h-8 w-8 place-items-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-950 ${focusRing}`}
                    >
                      <PhoneticIcon />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditFor({ w: cur.w, f: "g" })}
                      aria-label={
                        explain ? "Sửa giải thích" : "Thêm giải thích"
                      }
                      title={explain ? "Sửa giải thích" : "Thêm giải thích"}
                      className={`grid h-8 w-8 place-items-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-950 ${focusRing}`}
                    >
                      <NoteIcon />
                    </button>
                  </div>
                )}
                {editing === "m" ? (
                  <input
                    autoFocus
                    defaultValue={meaning}
                    maxLength={300}
                    aria-label="Nghĩa"
                    placeholder="Nghĩa"
                    onFocus={(e) => e.currentTarget.select()}
                    onBlur={(e) => {
                      const v = e.currentTarget.value.trim();
                      setNote(v === (detail?.m ?? "") ? "" : v);
                      setEditFor(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.currentTarget.blur();
                      else if (e.key === "Escape") {
                        e.currentTarget.value = meaning;
                        e.currentTarget.blur();
                      }
                    }}
                    className="z-[2] w-full border-0 border-b-2 border-slate-950 bg-transparent p-1 text-center text-2xl font-semibold text-slate-950 outline-none placeholder:text-slate-300"
                  />
                ) : meaning ? (
                  <p className="break-words text-[clamp(26px,7vw,34px)] font-semibold tracking-[-0.01em] text-slate-950">
                    {meaning}
                  </p>
                ) : (
                  <p className="text-base text-slate-400">Chưa có nghĩa</p>
                )}
                {editing === "g" ? (
                  <textarea
                    autoFocus
                    defaultValue={explain}
                    maxLength={300}
                    rows={3}
                    aria-label="Giải thích"
                    placeholder="Giải thích"
                    onFocus={(e) => e.currentTarget.select()}
                    onBlur={(e) => {
                      setExplain(e.currentTarget.value.trim());
                      setEditFor(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        e.currentTarget.blur();
                      } else if (e.key === "Escape") {
                        e.currentTarget.value = explain;
                        e.currentTarget.blur();
                      }
                    }}
                    className="z-[2] mt-3 w-full resize-none rounded-xl border border-slate-300 bg-transparent p-2 text-center text-sm text-slate-950 outline-none placeholder:text-slate-300 focus:border-slate-950"
                  />
                ) : (
                  explain && (
                    <p className="mt-2 line-clamp-4 max-w-[32ch] whitespace-pre-line break-words text-xs leading-[1.5] text-slate-500">
                      {explain}
                    </p>
                  )
                )}
                {editing === "p" ? (
                  <input
                    autoFocus
                    defaultValue={phonetic}
                    maxLength={100}
                    aria-label="Phiên âm"
                    placeholder="/phiên âm/"
                    onFocus={(e) => e.currentTarget.select()}
                    onBlur={(e) => {
                      const v = e.currentTarget.value.trim();
                      setPhon(v === (detail?.p ?? "") ? "" : v);
                      setEditFor(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.currentTarget.blur();
                      else if (e.key === "Escape") {
                        e.currentTarget.value = phonetic;
                        e.currentTarget.blur();
                      }
                    }}
                    className="z-[2] mt-3 w-full max-w-[16rem] border-0 border-b-2 border-slate-950 bg-transparent p-1 text-center text-base text-slate-950 outline-none placeholder:text-slate-300"
                  />
                ) : (
                  <p className="mt-2.5 text-[15px] text-slate-500">
                    {phonetic || (
                      <span className="text-slate-300">Chưa có phiên âm</span>
                    )}
                  </p>
                )}
                {detail && !editing && (
                  <p className="mt-2.5 max-w-[30ch] text-sm leading-[1.45] text-slate-500">
                    {detail.e}
                  </p>
                )}
              </div>
            </div>
            {fx && (
              <div
                key={fx.n}
                aria-hidden="true"
                className={`fc-stamp go ${fx.k}`}
              >
                {fx.k === "ok" ? (
                  <CheckIcon className="h-20 w-20" />
                ) : (
                  <CrossIcon className="h-20 w-20" />
                )}
              </div>
            )}
          </>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 rounded-[26px] border-[1.5px] border-dashed border-slate-200 text-sm text-slate-500">
            <BookIcon />
            {!q && !known_view ? (
              <>
                <span>Đã thuộc hết</span>
                <button
                  type="button"
                  onClick={() => setView("known")}
                  className={`mt-1 rounded-full bg-black px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-700 ${focusRing}`}
                >
                  Xem từ đã thuộc
                </button>
              </>
            ) : !q && known_view ? (
              <span>Chưa có từ nào đã thuộc</span>
            ) : (
              <span>Không có từ nào ở đây</span>
            )}
          </div>
        )}
      </div>

      <div className="flex items-center gap-1.5 self-center rounded-full border border-slate-200 bg-white p-1.5 shadow-[0_14px_34px_-18px_rgba(0,0,0,.28)]">
        <button
          type="button"
          onClick={() => go(-1)}
          disabled={!cur}
          aria-label="Từ trước"
          title="Từ trước (←)"
          className={`${ctlBtn} h-[42px] w-[42px]`}
        >
          <ArrowLeft />
        </button>
        <button
          type="button"
          onClick={() => mark("h")}
          disabled={!cur}
          aria-label="Chưa thuộc"
          title="Chưa thuộc (↓)"
          className={`${ctlBtn} h-14 w-14 hover:-rotate-[8deg]`}
        >
          <CrossIcon className="h-[22px] w-[22px]" />
        </button>
        <button
          type="button"
          onClick={() => mark("k")}
          disabled={!cur}
          aria-label="Đã thuộc"
          title="Đã thuộc (↑)"
          className={`${ctlBtn} h-14 w-14 !text-slate-950 hover:rotate-[8deg] hover:!bg-slate-950 hover:!text-white`}
        >
          <CheckIcon className="h-[22px] w-[22px]" />
        </button>
        <button
          type="button"
          onClick={() => go(1)}
          disabled={!cur}
          aria-label="Từ sau"
          title="Từ sau (→)"
          className={`${ctlBtn} h-[42px] w-[42px]`}
        >
          <ArrowRight />
        </button>
      </div>

      {cur && !q && (
        <SentencePanel
          key={cur.w}
          word={cur.w}
          known={data.s[cur.w] === "k"}
          sentences={data.e[cur.w] ?? []}
          onChange={setSentences}
        />
      )}

      {showStats && (
        <section
          className="rounded-3xl border border-slate-200 bg-white p-4"
          aria-label="Thống kê học từ"
        >
          <div className="grid grid-cols-3 gap-2 text-center">
            <div>
              <div className="text-2xl font-bold tabular-nums text-slate-950">
                {stats.done}
              </div>
              <div className="text-[11px] font-medium text-slate-500">
                Đã thuộc
              </div>
            </div>
            <div>
              <div className="text-2xl font-bold tabular-nums text-slate-950">
                {stats.left}
              </div>
              <div className="text-[11px] font-medium text-slate-500">
                Chưa thuộc
              </div>
            </div>
            <div>
              <div className="text-2xl font-bold tabular-nums text-slate-950">
                {stats.pct}%
              </div>
              <div className="text-[11px] font-medium text-slate-500">
                Hoàn thành
              </div>
            </div>
          </div>
          <div
            className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-200"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={stats.total}
            aria-valuenow={stats.done}
          >
            <i
              className="block h-full rounded-full bg-slate-950 transition-[width] duration-700"
              style={{ width: `${stats.pct}%` }}
            />
          </div>
          <p className="mt-2 text-center text-xs text-slate-500">
            {stats.left === 0
              ? "Bạn đã thuộc toàn bộ " + stats.total + " từ."
              : `Còn ${stats.left} / ${stats.total} từ chưa thuộc.`}
          </p>
          <p className="mt-1 text-center text-xs text-slate-500">
            Đã viết câu cho{" "}
            <b className="tabular-nums text-slate-950">{sentStats.words}</b> từ (
            <span className="tabular-nums">{sentStats.total}</span> câu)
          </p>
          <div className="mt-3 flex flex-col gap-1.5 border-t border-slate-100 pt-3">
            {stats.rows.map((r) => (
              <div
                key={r.l}
                className="flex items-center gap-2 text-[11px] font-semibold text-slate-500"
              >
                <span className="w-5 text-slate-950">{r.l}</span>
                <div className="h-1 flex-1 overflow-hidden rounded-full bg-slate-200">
                  <i
                    className="block h-full rounded-full bg-slate-950"
                    style={{
                      width: `${r.total ? (r.known / r.total) * 100 : 0}%`,
                    }}
                  />
                </div>
                <span className="w-[84px] text-right tabular-nums">
                  {r.known} / {r.total}
                  <span className="ml-1 font-normal opacity-60">
                    ({r.total ? Math.round((r.known / r.total) * 100) : 0}%)
                  </span>
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );

  if (pipWin) {
    return (
      <div className="mx-auto flex w-full max-w-md flex-col items-center gap-3 rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
        <PipIcon />
        <p>Thẻ học đang hiển thị ở cửa sổ nổi.</p>
        <button
          type="button"
          onClick={closePip}
          className={`rounded-full bg-black px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-700 ${focusRing}`}
        >
          Đưa thẻ về trang
        </button>
        {createPortal(content, pipWin.document.body)}
      </div>
    );
  }
  return (
    <>
      {content}
      {pipMsg && (
        <p className="mx-auto mt-2 max-w-md text-center text-xs text-red-600">
          {pipMsg}
        </p>
      )}
    </>
  );
}

/** Học từ vựng bằng thẻ. Chỉ admin mới vào được. */
export function EnglishUtility() {
  const { user, loading } = useAuth();
  const admin = useQuery<boolean>(`english-admin:${user?.id ?? "anon"}`, () =>
    user ? isCalendarAdmin() : Promise.resolve(false),
  );

  if (loading || (user && admin.status === "loading"))
    return (
      <div className="mx-auto h-96 w-full max-w-md animate-pulse rounded-3xl bg-slate-100" />
    );
  if (!user || admin.status !== "success" || !admin.data) {
    return (
      <p className="mx-auto max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm">
        Tiện ích này chỉ dành cho admin.
      </p>
    );
  }
  return <Deck userId={user.id} />;
}
