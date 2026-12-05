import { createClient } from "@/lib/supabase/client";

export type PinnedSite = { id: string; url: string; title: string; created_at: string };

export const MAX_PINS = 300;
const LOCAL_KEY = "pinned-sites:guest";

/** Chuẩn hóa link người dùng dán vào; trả về null nếu không phải http(s) hợp lệ. */
export function normalizeUrl(raw: string): { url: string; host: string } | null {
  let v = raw.trim();
  if (!v || /\s/.test(v)) return null;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(v)) v = `https://${v}`;
  try {
    const u = new URL(v);
    if ((u.protocol !== "https:" && u.protocol !== "http:") || !u.hostname.includes(".")) return null;
    if (u.href.length > 2048) return null;
    return { url: u.href, host: u.hostname.replace(/^www\./, "") };
  } catch {
    return null;
  }
}

// ---- Đã đăng nhập: lưu trên tài khoản (dùng được ở mọi thiết bị) ----

export async function listPins(): Promise<PinnedSite[]> {
  const { data, error } = await createClient()
    .from("pinned_sites")
    .select("id, url, title, created_at")
    .order("created_at", { ascending: false })
    .limit(MAX_PINS);
  if (error) throw error;
  return (data ?? []) as PinnedSite[];
}

export async function addPin(url: string, title: string): Promise<PinnedSite> {
  const { data, error } = await createClient().from("pinned_sites").insert({ url, title }).select("id, url, title, created_at").single();
  if (error) throw error;
  return data as PinnedSite;
}

export async function renamePin(id: string, title: string): Promise<void> {
  const { data, error } = await createClient().from("pinned_sites").update({ title }).eq("id", id).select("id");
  if (error) throw error;
  if (!data || data.length === 0) throw new Error("update_denied");
}

export async function removePin(id: string): Promise<void> {
  const { error } = await createClient().from("pinned_sites").delete().eq("id", id);
  if (error) throw error;
}

// ---- Chưa đăng nhập: lưu ngay trên trình duyệt này ----

export function readGuestPins(): PinnedSite[] {
  try {
    const raw = JSON.parse(window.localStorage.getItem(LOCAL_KEY) ?? "[]") as unknown;
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((x): x is PinnedSite => !!x && typeof x.id === "string" && typeof x.url === "string" && typeof x.title === "string")
      .slice(0, MAX_PINS);
  } catch {
    return [];
  }
}

export function writeGuestPins(list: PinnedSite[]): void {
  try {
    window.localStorage.setItem(LOCAL_KEY, JSON.stringify(list));
  } catch {
    /* bỏ qua */
  }
}
