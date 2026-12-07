"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import { useAuth } from "@/hooks/use-auth";
import { DowdeeTranslate } from "@/components/dowdee-translate";
import { PushPinIcon, TranslateIcon } from "@/components/utilities/tool-icons";
import { MAX_PINS, addPin, listPins, normalizeUrl, readGuestPins, removePin, renamePin, writeGuestPins, type PinnedSite } from "@/services/pinned-site-service";

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-950";
const iconBtn = `grid h-8 w-8 place-items-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-950 ${focusRing}`;

const Ico = ({ children }: { children: React.ReactNode }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-[17px] w-[17px]">
    {children}
  </svg>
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
const EditIcon = () => (
  <Ico>
    <path d="M4 20h4L19 9a2.1 2.1 0 0 0-4-4L4 16z" />
  </Ico>
);
const TrashIcon = () => (
  <Ico>
    <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
  </Ico>
);
const SearchIcon = () => (
  <Ico>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m20 20-4-4" />
  </Ico>
);

const ExternalIcon = () => (
  <Ico>
    <path d="M14 4h6v6M20 4l-9 9M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4" />
  </Ico>
);
const RefreshIcon = () => (
  <Ico>
    <path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" />
  </Ico>
);
const CloseIcon = () => (
  <Ico>
    <path d="M6 6l12 12M18 6 6 18" />
  </Ico>
);

// Các web chặn không cho nhúng vào khung của trang khác: mở bằng cửa sổ nhỏ riêng thay vì cửa sổ nổi.
const NO_EMBED_HOSTS = [
  "chatgpt.com",
  "openai.com",
  "claude.ai",
  "gemini.google.com",
  "google.com",
  "youtube.com",
  "facebook.com",
  "instagram.com",
  "x.com",
  "twitter.com",
  "linkedin.com",
  "github.com",
  "zalo.me",
  "tiktok.com",
  "netflix.com",
  "web.telegram.org",
];
// Mọi tên miền Google (google.com, google.com.vn, google.co.jp…) đều chặn nhúng.
const GOOGLE_HOST = /(^|\.)google\.[a-z]{2,3}(\.[a-z]{2})?$/;
const blocksEmbed = (host: string) => GOOGLE_HOST.test(host) || NO_EMBED_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));

/** Google Dịch có bản web dành cho điện thoại ở /m (gọn hơn, ít thanh trượt); các trang khác giữ nguyên. */
function mobileUrl(url: string): string {
  try {
    const u = new URL(url);
    if (!/^translate\.google\./.test(u.hostname) || u.pathname.startsWith("/m")) return url;
    const m = new URL(`${u.origin}/m`);
    for (const k of ["sl", "tl", "hl", "q"]) {
      const v = u.searchParams.get(k);
      if (v) m.searchParams.set(k, v);
    }
    return m.href;
  } catch {
    return url;
  }
}

type PipApi = { requestWindow(o?: { width?: number; height?: number }): Promise<Window> };
type Floating = { url: string; title: string; app?: "translate" };

const TRANSLATE_APP = { url: "dowdee://translate", title: "Dowdee Translate", app: "translate" } as const;

/** Nội dung cửa sổ nổi: thanh nhỏ phía trên + trang web được ghim. */
function FloatView({ item, onClose }: { item: Floating; onClose: () => void }) {
  const [n, setN] = useState(0);
  const host = hostOf(item.url);
  if (item.app === "translate") {
    return (
      <div className="flex h-screen flex-col bg-slate-50">
        <div className="flex h-10 shrink-0 items-center gap-1 border-b border-slate-200 bg-white px-3">
          <TranslateIcon className="mr-1 h-4 w-4 shrink-0 text-slate-950" />
          <span className="min-w-0 flex-1 truncate text-xs font-semibold text-slate-950">Dowdee Translate</span>
          <button type="button" onClick={onClose} aria-label="Đóng" title="Đóng" className={iconBtn}>
            <CloseIcon />
          </button>
        </div>
        <div className="min-h-0 flex-1">
          <DowdeeTranslate compact />
        </div>
      </div>
    );
  }
  return (
    <div className="flex h-screen flex-col bg-white">
      <div className="flex h-10 shrink-0 items-center gap-1 border-b border-slate-200 bg-white px-3">
        <span className="min-w-0 flex-1 truncate text-xs font-semibold text-slate-950" title={item.url}>
          {item.title}
          <span className="ml-1.5 font-normal text-slate-400">{host}</span>
        </span>
        <button type="button" onClick={() => setN((v) => v + 1)} aria-label="Tải lại" title="Tải lại" className={iconBtn}>
          <RefreshIcon />
        </button>
        <a href={item.url} target="_blank" rel="noopener noreferrer" aria-label="Mở trong tab mới" title="Mở trong tab mới (nếu trang không hiện)" className={iconBtn}>
          <ExternalIcon />
        </a>
        <button type="button" onClick={onClose} aria-label="Đóng" title="Đóng" className={iconBtn}>
          <CloseIcon />
        </button>
      </div>
      <iframe
        key={`${item.url}|${n}`}
        src={item.url}
        title={item.title}
        sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-presentation allow-downloads"
        allow="clipboard-write; fullscreen; picture-in-picture"
        className="min-h-0 w-full flex-1 border-0 bg-white"
      />
    </div>
  );
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function Favicon({ host }: { host: string }) {
  const [bad, setBad] = useState(false);
  if (bad) {
    return <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-base font-semibold uppercase text-slate-600">{host.charAt(0)}</span>;
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64`}
      alt=""
      width={40}
      height={40}
      loading="lazy"
      onError={() => setBad(true)}
      className="h-10 w-10 shrink-0 rounded-xl bg-slate-100 object-contain p-1.5"
    />
  );
}

export function PinnedSites() {
  const { user, loading } = useAuth();
  const userId = user?.id ?? null;
  const [pins, setPins] = useState<PinnedSite[]>([]);
  const [ready, setReady] = useState(false);
  const [input, setInput] = useState("");
  const [msg, setMsg] = useState("");
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const copyTimer = useRef<number | undefined>(undefined);
  const [note, setNote] = useState("");
  const [pipWin, setPipWin] = useState<Window | null>(null);
  const [floating, setFloating] = useState<Floating | null>(null);
  const [showInline, setShowInline] = useState(false);
  const pipRef = useRef<Window | null>(null);

  useEffect(() => {
    pipRef.current = pipWin;
  }, [pipWin]);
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

  const closeFloat = useCallback(() => {
    try {
      pipRef.current?.close();
    } catch {
      /* bỏ qua */
    }
    setPipWin(null);
    setFloating(null);
  }, []);

  // Ghim trang web thành cửa sổ nổi luôn nằm trên cùng (Chrome/Edge 116+ trên máy tính).
  const openFloat = useCallback(async (url: string, title: string, app?: "translate") => {
    const item: Floating = { url, title, app };
    if (!app && blocksEmbed(hostOf(url))) {
      const target = mobileUrl(url);
      const w = window.open(target, "pinned-site-popup", "popup,width=420,height=640");
      if (w) w.opener = null;
      setMsg("");
      setNote(w ? `${hostOf(url)} không cho nhúng vào cửa sổ nổi nên được mở bằng cửa sổ nhỏ riêng${target !== url ? " (bản web điện thoại)" : ""}.` : "Trình duyệt đã chặn cửa sổ bật lên. Hãy cho phép cửa sổ bật lên cho trang này.");
      return;
    }
    setNote("");
    if (pipRef.current && !pipRef.current.closed) {
      setFloating(item);
      return;
    }
    const api = (window as unknown as { documentPictureInPicture?: PipApi }).documentPictureInPicture;
    if (!api) {
      if (app) {
        // App của mình nằm ngay trong trang: không cần cửa sổ nổi thì vẫn dùng được.
        setShowInline(true);
        setMsg("Trình duyệt này chưa hỗ trợ cửa sổ nổi luôn nằm trên cùng, nên Dowdee Translate được mở ngay trong trang. Hãy dùng Chrome hoặc Edge bản mới trên máy tính để ghim nổi.");
        return;
      }
      // Trình duyệt chưa hỗ trợ: mở cửa sổ nhỏ riêng (không tự nằm trên cùng).
      window.open(url, "_blank", "popup,width=420,height=640,noopener,noreferrer");
      setMsg("Trình duyệt này chưa hỗ trợ cửa sổ nổi luôn nằm trên cùng, nên trang được mở trong cửa sổ nhỏ. Hãy dùng Chrome hoặc Edge bản mới trên máy tính.");
      return;
    }
    try {
      const w = await api.requestWindow({ width: 420, height: 640 });
      for (const el of Array.from(document.querySelectorAll<HTMLElement>('link[rel="stylesheet"], style'))) {
        if (el instanceof HTMLLinkElement) {
          const l = w.document.createElement("link");
          l.rel = "stylesheet";
          l.href = el.href;
          w.document.head.appendChild(l);
        } else w.document.head.appendChild(el.cloneNode(true));
      }
      w.document.documentElement.className = document.documentElement.className;
      w.document.body.className = "bg-white font-sans antialiased";
      w.document.body.style.cssText = "margin:0;height:100vh;overflow:hidden";
      w.addEventListener("pagehide", () => {
        setPipWin(null);
        setFloating(null);
      });
      setMsg("");
      setPipWin(w);
      setFloating(item);
    } catch {
      setMsg("Không mở được cửa sổ nổi. Hãy bấm lại vào trang cần ghim.");
    }
  }, []);

  // Nạp danh sách: tài khoản (Supabase) nếu đã đăng nhập, ngược lại lấy trong trình duyệt.
  useEffect(() => {
    if (loading) return;
    let cancelled = false;
    (userId ? listPins() : Promise.resolve().then(readGuestPins))
      .then((list) => {
        if (cancelled) return;
        setPins(list);
        setReady(true);
      })
      .catch(() => {
        if (cancelled) return;
        setMsg("Không tải được danh sách ghim. Hãy thử lại sau.");
        setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [loading, userId]);

  useEffect(() => () => window.clearTimeout(copyTimer.current), []);

  const pinUrl = useCallback(
    async (raw: string): Promise<boolean> => {
      const n = normalizeUrl(raw);
      if (!n) {
        setMsg("Link không hợp lệ. Hãy dán địa chỉ bắt đầu bằng https://");
        return false;
      }
      if (pins.some((p) => p.url === n.url)) {
        setMsg("Trang này đã được ghim rồi.");
        return false;
      }
      if (pins.length >= MAX_PINS) {
        setMsg(`Bạn đã ghim tối đa ${MAX_PINS} trang. Hãy xóa bớt trước khi thêm.`);
        return false;
      }
      try {
        const item: PinnedSite = userId
          ? await addPin(n.url, n.host.slice(0, 120))
          : { id: crypto.randomUUID(), url: n.url, title: n.host.slice(0, 120), created_at: new Date().toISOString() };
        setPins((cur) => {
          const next = [item, ...cur];
          if (!userId) writeGuestPins(next);
          return next;
        });
        setMsg("");
        return true;
      } catch {
        setMsg("Không ghim được trang này. Hãy thử lại.");
        return false;
      }
    },
    [pins, userId],
  );

  const submit = async () => {
    if (!input.trim()) return;
    const n = normalizeUrl(input);
    if (n) void openFloat(n.url, n.host); // mở trước khi chờ lưu để còn thao tác của người dùng
    if (await pinUrl(input)) setInput("");
  };

  // Dán link vào ô là ghim luôn, không cần bấm thêm nút.
  const onPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData("text");
    const n = normalizeUrl(text);
    if (!n) return;
    e.preventDefault();
    void openFloat(n.url, n.host);
    void pinUrl(text).then((ok) => {
      if (!ok) setInput(text.trim());
    });
  };

  const remove = async (p: PinnedSite) => {
    try {
      if (userId) await removePin(p.id);
      setPins((cur) => {
        const next = cur.filter((x) => x.id !== p.id);
        if (!userId) writeGuestPins(next);
        return next;
      });
    } catch {
      setMsg("Không xóa được. Hãy thử lại.");
    }
  };

  const saveTitle = async (p: PinnedSite) => {
    const title = draft.trim().slice(0, 120);
    setEditing(null);
    if (!title || title === p.title) return;
    try {
      if (userId) await renamePin(p.id, title);
      setPins((cur) => {
        const next = cur.map((x) => (x.id === p.id ? { ...x, title } : x));
        if (!userId) writeGuestPins(next);
        return next;
      });
    } catch {
      setMsg("Không đổi được tên. Hãy thử lại.");
    }
  };

  const copy = async (p: PinnedSite) => {
    try {
      await navigator.clipboard.writeText(p.url);
      setCopied(p.id);
      window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(null), 1500);
    } catch {
      setMsg("Không sao chép được link.");
    }
  };

  const shown = useMemo(() => {
    const k = q.trim().toLowerCase();
    return k ? pins.filter((p) => p.title.toLowerCase().includes(k) || p.url.toLowerCase().includes(k)) : pins;
  }, [pins, q]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-2">
        <label className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-full border border-slate-200 bg-white px-4 text-slate-400 focus-within:border-slate-950">
          <PushPinIcon className="h-[18px] w-[18px] shrink-0" />
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onPaste={onPaste}
            onKeyDown={(e) => e.key === "Enter" && void submit()}
            placeholder="Dán link để ghim trang web thành cửa sổ nổi"
            aria-label="Link trang web"
            autoComplete="off"
            inputMode="url"
            className="min-w-0 flex-1 bg-transparent text-sm text-slate-950 outline-none placeholder:text-slate-400"
          />
        </label>
        <button type="button" onClick={() => void submit()} className={`h-11 rounded-full bg-black px-5 text-sm font-medium text-white transition hover:bg-slate-700 ${focusRing}`}>
          Ghim
        </button>
      </div>

      <div className="rounded-3xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-slate-950 text-white">
            <TranslateIcon className="h-6 w-6" />
          </span>
          <div className="min-w-0 flex-1 basis-48">
            <h2 className="text-base font-semibold text-slate-950">Dowdee Translate</h2>
            <p className="text-xs leading-5 text-slate-500">Dịch nhanh như Google Dịch, ghim thành cửa sổ nổi để vừa làm việc vừa dịch.</p>
          </div>
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              onClick={() => {
                setShowInline(false);
                void openFloat(TRANSLATE_APP.url, TRANSLATE_APP.title, TRANSLATE_APP.app);
              }}
              className={`inline-flex h-10 items-center gap-2 rounded-full bg-black px-4 text-sm font-medium text-white transition hover:bg-slate-700 ${focusRing}`}
            >
              <PushPinIcon className="h-4 w-4" />
              Ghim nổi
            </button>
            <button
              type="button"
              onClick={() => setShowInline((v) => !v)}
              aria-expanded={showInline}
              className={`h-10 rounded-full border border-slate-200 px-4 text-sm font-medium text-slate-700 transition hover:border-slate-950 hover:text-slate-950 ${focusRing}`}
            >
              {showInline ? "Thu gọn" : "Dùng tại đây"}
            </button>
          </div>
        </div>
        {showInline && (
          <div className="mt-4">
            <DowdeeTranslate />
          </div>
        )}
      </div>

      {floating && (
        <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm">
          <PushPinIcon className="h-[18px] w-[18px] shrink-0" />
          <span className="min-w-0 flex-1 truncate text-slate-700">
            Đang ghim: <b className="text-slate-950">{floating.title}</b>
          </span>
          <button type="button" onClick={closeFloat} className={`rounded-full px-3 py-1.5 text-[13px] font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-950 ${focusRing}`}>
            Bỏ ghim
          </button>
        </div>
      )}

      {note && <p className="rounded-2xl bg-slate-100 px-4 py-3 text-xs leading-5 text-slate-600">{note}</p>}

      {msg && (
        <p role="alert" className="text-sm text-red-600">
          {msg}
        </p>
      )}

      {!loading && !user && (
        <p className="rounded-2xl bg-slate-100 px-4 py-3 text-xs leading-5 text-slate-600">
          Bạn chưa đăng nhập nên các trang ghim chỉ lưu trên trình duyệt này.{" "}
          <Link href="/login/" className="font-semibold text-slate-950 underline">
            Đăng nhập
          </Link>{" "}
          để ghim dùng được trên mọi thiết bị.
        </p>
      )}

      {pins.length > 6 && (
        <label className="flex h-10 items-center gap-2 rounded-full border border-slate-200 bg-white px-4 text-slate-400 focus-within:border-slate-950">
          <SearchIcon />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm trang đã ghim" aria-label="Tìm trang đã ghim" className="min-w-0 flex-1 bg-transparent text-sm text-slate-950 outline-none placeholder:text-slate-400" />
        </label>
      )}

      {!ready ? (
        <p className="py-10 text-center text-sm text-slate-400">Đang tải…</p>
      ) : pins.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-3xl border border-dashed border-slate-200 py-14 text-sm text-slate-500">
          <PushPinIcon className="h-6 w-6" />
          Chưa có trang nào được ghim
        </div>
      ) : shown.length === 0 ? (
        <p className="py-10 text-center text-sm text-slate-400">Không có trang nào khớp</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {shown.map((p) => {
            const host = hostOf(p.url);
            return (
              <li key={p.id} className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 transition hover:border-slate-900">
                <Favicon host={host} />
                <div className="min-w-0 flex-1">
                  {editing === p.id ? (
                    <input
                      autoFocus
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onBlur={() => void saveTitle(p)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") void saveTitle(p);
                        if (e.key === "Escape") setEditing(null);
                      }}
                      maxLength={120}
                      aria-label="Tên trang"
                      className="h-8 w-full rounded-lg border border-slate-300 px-2 text-sm outline-none focus:border-slate-950"
                    />
                  ) : (
                    <button type="button" onClick={() => void openFloat(p.url, p.title)} title="Ghim thành cửa sổ nổi" className={`block w-full rounded text-left ${focusRing}`}>
                      <span className="block truncate text-sm font-semibold text-slate-950">{p.title}</span>
                      <span className="block truncate text-xs text-slate-500">{host}</span>
                    </button>
                  )}
                </div>
                <div className="flex shrink-0 items-center">
                  <a href={p.url} target="_blank" rel="noopener noreferrer" aria-label="Mở trong tab mới" title="Mở trong tab mới" className={iconBtn}>
                    <ExternalIcon />
                  </a>
                  <button type="button" onClick={() => void copy(p)} aria-label="Sao chép link" title={copied === p.id ? "Đã sao chép" : "Sao chép link"} className={`${iconBtn} ${copied === p.id ? "!text-emerald-600" : ""}`}>
                    {copied === p.id ? <CheckIcon /> : <CopyIcon />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(p.id);
                      setDraft(p.title);
                    }}
                    aria-label="Đổi tên"
                    title="Đổi tên"
                    className={iconBtn}
                  >
                    <EditIcon />
                  </button>
                  <button type="button" onClick={() => void remove(p)} aria-label="Bỏ ghim" title="Bỏ ghim" className={iconBtn}>
                    <TrashIcon />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {pipWin && floating && createPortal(<FloatView item={floating} onClose={closeFloat} />, pipWin.document.body)}
    </div>
  );
}
