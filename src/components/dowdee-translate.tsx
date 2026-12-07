"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AUTO, LANGS, MAX_CHARS, langName, speechLang, translateText } from "@/lib/translate";

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-950";
const iconBtn = `grid h-8 w-8 place-items-center rounded-full text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-950 disabled:pointer-events-none disabled:opacity-30 ${focusRing}`;
const selectCls = `h-10 min-w-0 flex-1 rounded-full border border-slate-200 bg-white px-3 text-sm font-medium text-slate-950 outline-none transition focus:border-slate-950`;

const Ico = ({ children }: { children: React.ReactNode }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-[17px] w-[17px]">
    {children}
  </svg>
);
const SwapIcon = () => (
  <Ico>
    <path d="M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7" />
  </Ico>
);
const SpeakerIcon = () => (
  <Ico>
    <path d="M11 5 6 9H3v6h3l5 4zM15.5 9a4.5 4.5 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" />
  </Ico>
);
const CopyIcon = () => (
  <Ico>
    <rect x="9" y="9" width="11" height="11" rx="2.5" />
    <path d="M5 15V6.5A2.5 2.5 0 0 1 7.5 4H15" />
  </Ico>
);
const CheckIcon = () => (
  <Ico>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </Ico>
);
const CloseIcon = () => (
  <Ico>
    <path d="M6 6l12 12M18 6 6 18" />
  </Ico>
);
const ClockIcon = () => (
  <Ico>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 2" />
  </Ico>
);
const PasteIcon = () => (
  <Ico>
    <rect x="6" y="5" width="12" height="16" rx="2.5" />
    <path d="M9 5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7H9z" />
  </Ico>
);

type HistoryItem = { id: string; from: string; to: string; src: string; out: string };
type Done = { key: string; text: string; detected: string | null; engine: "google" | "mymemory" };

const LANG_KEY = "dowdee-translate:langs";
const HIST_KEY = "dowdee-translate:history";
const MAX_HISTORY = 12;

function readLangs(): { from: string; to: string } {
  const fallback = { from: AUTO, to: "vi" };
  try {
    const v = JSON.parse(window.localStorage.getItem(LANG_KEY) ?? "null") as { from?: unknown; to?: unknown } | null;
    const ok = (c: unknown, auto: boolean): c is string => typeof c === "string" && ((auto && c === AUTO) || LANGS.some((l) => l.code === c));
    if (v && ok(v.from, true) && ok(v.to, false)) return { from: v.from, to: v.to };
  } catch {
    /* bỏ qua */
  }
  return fallback;
}

function readHistory(): HistoryItem[] {
  try {
    const raw = JSON.parse(window.localStorage.getItem(HIST_KEY) ?? "[]") as unknown;
    if (!Array.isArray(raw)) return [];
    return raw.filter((x): x is HistoryItem => !!x && typeof x.id === "string" && typeof x.src === "string" && typeof x.out === "string" && typeof x.from === "string" && typeof x.to === "string").slice(0, MAX_HISTORY);
  } catch {
    return [];
  }
}

function save(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* bỏ qua */
  }
}

/** Sao chép văn bản; chạy được cả trong cửa sổ nổi (Picture-in-Picture) nơi Clipboard API hay bị từ chối. */
async function copyText(text: string, doc: Document): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = doc.createElement("textarea");
      ta.value = text;
      ta.style.cssText = "position:fixed;opacity:0;pointer-events:none";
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

/**
 * Dowdee Translate – app dịch giống Google Dịch.
 * compact = true khi nằm trong cửa sổ nổi (lấp đầy chiều cao cửa sổ, xếp dọc).
 */
export function DowdeeTranslate({ compact = false }: { compact?: boolean }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [{ from, to }, setLangs] = useState(readLangs);
  const [text, setText] = useState("");
  const [done, setDone] = useState<Done | null>(null);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>(readHistory);
  const [showHistory, setShowHistory] = useState(false);
  const [copied, setCopied] = useState<"src" | "out" | null>(null);
  const copyTimer = useRef<number | undefined>(undefined);

  const q = text.trim();
  const key = `${from}|${to}|${q}`;
  const current = done?.key === key ? done : null;
  const failed = failedKey === key;
  const loading = !!q && !current && !failed;
  const output = current?.text ?? (q ? done?.text ?? "" : "");
  const detected = current?.detected ?? null;

  useEffect(() => () => window.clearTimeout(copyTimer.current), []);

  // Tự dịch sau khi ngừng gõ ~0,5 giây.
  useEffect(() => {
    if (!q) return;
    const ctrl = new AbortController();
    const k = `${from}|${to}|${q}`;
    const timer = window.setTimeout(async () => {
      try {
        const r = await translateText(q, from, to, ctrl.signal);
        if (ctrl.signal.aborted) return;
        setDone({ key: k, text: r.text, detected: r.detected, engine: r.engine });
        setFailedKey(null);
        setHistory((cur) => {
          const item: HistoryItem = { id: crypto.randomUUID(), from, to, src: q.slice(0, 600), out: r.text.slice(0, 1200) };
          const next = [item, ...cur.filter((h) => !(h.src === item.src && h.to === to))].slice(0, MAX_HISTORY);
          save(HIST_KEY, next);
          return next;
        });
      } catch {
        if (!ctrl.signal.aborted) setFailedKey(k);
      }
    }, 550);
    return () => {
      window.clearTimeout(timer);
      ctrl.abort();
    };
  }, [q, from, to]);

  const setPair = useCallback((next: { from: string; to: string }) => {
    setLangs(next);
    save(LANG_KEY, next);
  }, []);

  const swap = () => {
    const newFrom = to;
    const newTo = from === AUTO ? detected : from;
    if (!newTo) return;
    setPair({ from: newFrom, to: newTo });
    if (output && current) setText(output);
  };

  const flash = (which: "src" | "out") => {
    setCopied(which);
    window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => setCopied(null), 1400);
  };

  const copy = async (which: "src" | "out") => {
    const value = which === "src" ? text : output;
    if (value && (await copyText(value, rootRef.current?.ownerDocument ?? document))) flash(which);
  };

  const paste = async () => {
    try {
      const t = await navigator.clipboard.readText();
      if (t) setText(t.slice(0, MAX_CHARS));
    } catch {
      /* người dùng từ chối quyền: bỏ qua */
    }
  };

  const speak = (value: string, lang: string) => {
    const synth = window.speechSynthesis;
    if (!value || !synth) return;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(value);
    if (lang && lang !== AUTO) u.lang = speechLang(lang);
    synth.speak(u);
  };

  const canSwap = from !== AUTO || !!detected;
  const srcLang = from === AUTO ? detected ?? AUTO : from;
  const sourceOptions = useMemo(() => LANGS, []);

  const panel = compact ? "flex min-h-0 flex-1 flex-col" : "flex min-h-[11rem] flex-col";
  const area = `min-h-0 w-full flex-1 resize-none bg-transparent px-4 pt-3 text-[17px] leading-7 text-slate-950 outline-none placeholder:text-slate-400 ${compact ? "" : "min-h-[8rem]"}`;

  return (
    <div ref={rootRef} className={`flex flex-col gap-3 ${compact ? "h-full min-h-0 bg-slate-50 p-3" : ""}`}>
      <div className="flex items-center gap-2">
        <select value={from} onChange={(e) => setPair({ from: e.target.value, to })} aria-label="Ngôn ngữ nguồn" className={selectCls}>
          <option value={AUTO}>Phát hiện ngôn ngữ</option>
          {sourceOptions.map((l) => (
            <option key={l.code} value={l.code}>
              {l.name}
            </option>
          ))}
        </select>
        <button type="button" onClick={swap} disabled={!canSwap} aria-label="Đổi chiều dịch" title={canSwap ? "Đổi chiều dịch" : "Hãy nhập văn bản để nhận diện ngôn ngữ trước"} className={`grid h-10 w-10 shrink-0 place-items-center rounded-full border border-slate-200 bg-white text-slate-700 transition hover:border-slate-950 hover:text-slate-950 disabled:pointer-events-none disabled:opacity-40 ${focusRing}`}>
          <SwapIcon />
        </button>
        <select value={to} onChange={(e) => setPair({ from, to: e.target.value })} aria-label="Ngôn ngữ đích" className={selectCls}>
          {LANGS.map((l) => (
            <option key={l.code} value={l.code}>
              {l.name}
            </option>
          ))}
        </select>
      </div>

      <div className={`${compact ? "flex min-h-0 flex-1 flex-col gap-3" : "grid gap-3 md:grid-cols-2"}`}>
        <section className={`${panel} rounded-2xl border border-slate-200 bg-white focus-within:border-slate-950`}>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={MAX_CHARS}
            placeholder="Nhập văn bản cần dịch"
            aria-label="Văn bản cần dịch"
            spellCheck={false}
            className={area}
          />
          <div className="flex h-11 shrink-0 items-center gap-0.5 px-2">
            <button type="button" onClick={() => speak(text, srcLang)} disabled={!q} aria-label="Nghe văn bản gốc" title="Nghe" className={iconBtn}>
              <SpeakerIcon />
            </button>
            <button type="button" onClick={() => void copy("src")} disabled={!q} aria-label="Sao chép văn bản gốc" title={copied === "src" ? "Đã sao chép" : "Sao chép"} className={`${iconBtn} ${copied === "src" ? "!text-emerald-600" : ""}`}>
              {copied === "src" ? <CheckIcon /> : <CopyIcon />}
            </button>
            {!text && (
              <button type="button" onClick={() => void paste()} aria-label="Dán từ bộ nhớ tạm" title="Dán" className={iconBtn}>
                <PasteIcon />
              </button>
            )}
            {from === AUTO && detected && <span className="ml-1 truncate text-xs text-slate-500">Nhận diện: {langName(detected)}</span>}
            <span className="ml-auto pr-1 text-xs tabular-nums text-slate-400">
              {text.length}/{MAX_CHARS}
            </span>
            {text && (
              <button type="button" onClick={() => setText("")} aria-label="Xóa văn bản" title="Xóa" className={iconBtn}>
                <CloseIcon />
              </button>
            )}
          </div>
        </section>

        <section className={`${panel} rounded-2xl bg-slate-100`}>
          <div role="status" aria-live="polite" className={`min-h-0 flex-1 overflow-y-auto whitespace-pre-wrap break-words px-4 pt-3 text-[17px] leading-7 transition-opacity ${compact ? "" : "min-h-[8rem]"} ${loading ? "opacity-50" : ""} ${output ? "text-slate-950" : "text-slate-400"}`}>
            {failed ? <span className="text-sm text-red-600">Không dịch được. Hãy kiểm tra kết nối mạng rồi sửa lại văn bản để thử lại.</span> : output || (q ? "Đang dịch…" : "Bản dịch hiện ở đây")}
          </div>
          <div className="flex h-11 shrink-0 items-center gap-0.5 px-2">
            <button type="button" onClick={() => speak(output, to)} disabled={!current} aria-label="Nghe bản dịch" title="Nghe" className={iconBtn}>
              <SpeakerIcon />
            </button>
            <button type="button" onClick={() => void copy("out")} disabled={!current} aria-label="Sao chép bản dịch" title={copied === "out" ? "Đã sao chép" : "Sao chép"} className={`${iconBtn} ${copied === "out" ? "!text-emerald-600" : ""}`}>
              {copied === "out" ? <CheckIcon /> : <CopyIcon />}
            </button>
            {current?.engine === "mymemory" && <span className="ml-1 truncate text-xs text-slate-400">Nguồn dự phòng</span>}
            <button type="button" onClick={() => setShowHistory((v) => !v)} aria-expanded={showHistory} aria-label="Lịch sử dịch" title="Lịch sử dịch" className={`${iconBtn} ml-auto ${showHistory ? "!bg-slate-950 !text-white" : ""}`}>
              <ClockIcon />
            </button>
          </div>
        </section>
      </div>

      {showHistory && (
        <section aria-label="Lịch sử dịch" className={`rounded-2xl border border-slate-200 bg-white ${compact ? "max-h-44 shrink-0 overflow-y-auto" : ""}`}>
          {history.length === 0 ? (
            <p className="px-4 py-5 text-center text-sm text-slate-400">Chưa có bản dịch nào</p>
          ) : (
            <>
              <ul className="divide-y divide-slate-100">
                {history.map((h) => (
                  <li key={h.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setPair({ from: h.from, to: h.to });
                        setText(h.src);
                        setShowHistory(false);
                      }}
                      className={`block w-full px-4 py-2.5 text-left transition hover:bg-slate-50 ${focusRing}`}
                    >
                      <span className="block truncate text-sm font-medium text-slate-950">{h.src}</span>
                      <span className="block truncate text-xs text-slate-500">{h.out}</span>
                    </button>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() => {
                  setHistory([]);
                  save(HIST_KEY, []);
                }}
                className={`w-full rounded-b-2xl border-t border-slate-100 px-4 py-2.5 text-xs font-semibold text-slate-500 transition hover:text-slate-950 ${focusRing}`}
              >
                Xóa lịch sử
              </button>
            </>
          )}
        </section>
      )}
    </div>
  );
}
