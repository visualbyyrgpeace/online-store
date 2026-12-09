import { createClient } from "@/lib/supabase/client";

/** pos: vị trí đang học (cấp độ + từ) để mở lại đúng chỗ trên mọi thiết bị. s: trạng thái từng từ ("k" = đã thuộc, "h" = chưa thuộc); n: nghĩa admin tự điền; p: phiên âm admin tự điền; g: giải thích admin tự điền; e: các câu tự viết cho từng từ (chỉ từ đã thuộc); t: thời điểm sửa gần nhất (ms). */
export type EnglishData = { s: Record<string, "k" | "h">; n: Record<string, string>; p: Record<string, string>; g: Record<string, string>; e: Record<string, string[]>; t: number; pos?: { l: string; w: string } };

export const EMPTY_ENGLISH_DATA: EnglishData = { s: {}, n: {}, p: {}, g: {}, e: {}, t: 0 };

export function normalizeEnglishData(raw: unknown): EnglishData {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const s: EnglishData["s"] = {};
  const n: EnglishData["n"] = {};
  const p: EnglishData["p"] = {};
  const g: EnglishData["g"] = {};
  if (o.s && typeof o.s === "object") {
    for (const [k, v] of Object.entries(o.s as Record<string, unknown>)) if (v === "k" || v === "h") s[k] = v;
  }
  if (o.n && typeof o.n === "object") {
    for (const [k, v] of Object.entries(o.n as Record<string, unknown>)) if (typeof v === "string" && v) n[k] = v.slice(0, 300);
  }
  if (o.p && typeof o.p === "object") {
    for (const [k, v] of Object.entries(o.p as Record<string, unknown>)) if (typeof v === "string" && v) p[k] = v.slice(0, 100);
  }
  if (o.g && typeof o.g === "object") {
    for (const [k, v] of Object.entries(o.g as Record<string, unknown>)) if (typeof v === "string" && v) g[k] = v.slice(0, 300);
  }
  const e: EnglishData["e"] = {};
  if (o.e && typeof o.e === "object") {
    for (const [k, v] of Object.entries(o.e as Record<string, unknown>)) {
      if (!Array.isArray(v)) continue;
      const list = v
        .filter((x): x is string => typeof x === "string" && x.trim() !== "")
        .map((x) => x.trim().slice(0, 300))
        .slice(0, 20);
      if (list.length) e[k] = list;
    }
  }
  let pos: EnglishData["pos"];
  const rp = o.pos as { l?: unknown; w?: unknown } | undefined;
  if (rp && typeof rp === "object" && typeof rp.l === "string" && typeof rp.w === "string" && rp.w) pos = { l: rp.l.slice(0, 10), w: rp.w.slice(0, 100) };
  return { s, n, p, g, e, t: typeof o.t === "number" && Number.isFinite(o.t) ? o.t : 0, ...(pos ? { pos } : {}) };
}

/** Đọc tiến độ trên máy chủ. ok = false khi lỗi hoặc chưa chạy migration (khi đó app vẫn học bình thường, chỉ lưu trên máy). */
export async function loadEnglishProgress(): Promise<{ ok: true; data: EnglishData | null } | { ok: false }> {
  const { data, error } = await createClient().from("english_progress").select("data").maybeSingle();
  if (error) return { ok: false };
  return { ok: true, data: data ? normalizeEnglishData((data as { data: unknown }).data) : null };
}

export async function saveEnglishProgress(value: EnglishData): Promise<boolean> {
  const supabase = createClient();
  const { data: session } = await supabase.auth.getSession();
  const userId = session.session?.user.id;
  if (!userId) return false;
  const { error } = await supabase
    .from("english_progress")
    .upsert({ user_id: userId, data: value, updated_at: new Date(value.t || Date.now()).toISOString() }, { onConflict: "user_id" });
  return !error;
}
