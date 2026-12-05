"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/hooks/use-auth";
import { PushPinIcon } from "@/components/utilities/tool-icons";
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
    if (await pinUrl(input)) setInput("");
  };

  // Dán link vào ô là ghim luôn, không cần bấm thêm nút.
  const onPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData("text");
    if (!normalizeUrl(text)) return;
    e.preventDefault();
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
            placeholder="Dán link trang web để ghim"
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
                    <a href={p.url} target="_blank" rel="noopener noreferrer" className={`block rounded ${focusRing}`}>
                      <span className="block truncate text-sm font-semibold text-slate-950">{p.title}</span>
                      <span className="block truncate text-xs text-slate-500">{host}</span>
                    </a>
                  )}
                </div>
                <div className="flex shrink-0 items-center">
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
    </div>
  );
}
