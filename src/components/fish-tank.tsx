"use client";

import Link from "next/link";
import { useEffect, useState, type CSSProperties } from "react";
import { useAuth } from "@/hooks/use-auth";
import { feedMyFish, getMyFish } from "@/services/fish-service";

export function FishTank({ large = false }: { large?: boolean }) {
  const { user, loading } = useAuth();
  const userId = user?.id;
  const [fish, setFish] = useState<{ owner: string; fullness: number } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // Tải cá, rồi cập nhật độ đói mỗi phút và khi quay lại tab.
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    const load = () =>
      getMyFish()
        .then((fullness) => {
          if (cancelled) return;
          setFish({ owner: userId, fullness });
          setError("");
        })
        .catch((err) => {
          console.error(err);
          if (!cancelled) setError("Chưa tải được cá. Vui lòng thử lại sau.");
        });
    void load();
    const timer = window.setInterval(load, 60_000);
    window.addEventListener("focus", load);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener("focus", load);
    };
  }, [userId]);

  const fullness = fish && fish.owner === userId ? fish.fullness : null;
  const hungry = fullness !== null && fullness < 30;
  const status = fullness === null ? "" : hungry ? "Cá đang đói" : fullness < 70 ? "Cá hơi đói" : "Cá đang no";

  async function feed() {
    if (!userId) return;
    setBusy(true);
    setError("");
    try {
      setFish({ owner: userId, fullness: await feedMyFish() });
    } catch (err) {
      console.error(err);
      setError("Chưa cho ăn được. Vui lòng thử lại.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="Bể cá" className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className={`relative overflow-hidden bg-sky-100 ${large ? "h-64" : "h-28"}`}>
        {fullness !== null && (
          <div className="fish-swim absolute top-1/3 w-20" style={{ "--swim": hungry ? "18s" : "9s" } as CSSProperties}>
            <svg viewBox="0 0 80 44" className={`fish-face w-20 ${hungry ? "text-slate-400" : "text-orange-500"}`} aria-hidden>
              <path fill="currentColor" d="M20 22 2 6v32z" />
              <ellipse fill="currentColor" cx="45" cy="22" rx="30" ry="18" />
              <circle fill="white" cx="62" cy="17" r="5" />
              <circle fill="black" cx="63" cy="17" r="2.5" />
            </svg>
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 h-3 bg-amber-200" />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
        {loading ? (
          <span className="text-slate-500">Đang tải…</span>
        ) : !user ? (
          <p>
            <Link href="/login/" className="font-medium underline">Đăng nhập</Link> để nhận 1 con cá.
          </p>
        ) : (
          <>
            <div aria-live="polite">
              {error || (fullness === null ? "Đang tải cá…" : `${status}. Độ no ${fullness}%`)}
              {fullness !== null && <progress className="ml-2 h-2 w-24 align-middle" max={100} value={fullness} aria-label="Độ no" />}
            </div>
            <button
              type="button"
              onClick={feed}
              disabled={busy || fullness === null || fullness >= 100}
              className="rounded-lg bg-black px-4 py-2 font-medium text-white hover:bg-slate-700 disabled:opacity-40"
            >
              Cho ăn
            </button>
          </>
        )}
      </div>
    </section>
  );
}
