/**
 * Dịch văn bản cho Dowdee Translate.
 * Site là static export (không có server) nên gọi thẳng từ trình duyệt:
 * 1) Google (endpoint công khai, không cần khóa) – nhanh, hỗ trợ tự nhận diện ngôn ngữ.
 * 2) MyMemory – nguồn dự phòng khi nguồn 1 lỗi hoặc bị chặn.
 */

export type Lang = { code: string; name: string };

export const AUTO = "auto";
export const MAX_CHARS = 5000;

export const LANGS: Lang[] = [
  { code: "vi", name: "Tiếng Việt" },
  { code: "en", name: "Tiếng Anh" },
  { code: "zh-CN", name: "Tiếng Trung (giản thể)" },
  { code: "zh-TW", name: "Tiếng Trung (phồn thể)" },
  { code: "ja", name: "Tiếng Nhật" },
  { code: "ko", name: "Tiếng Hàn" },
  { code: "fr", name: "Tiếng Pháp" },
  { code: "de", name: "Tiếng Đức" },
  { code: "es", name: "Tiếng Tây Ban Nha" },
  { code: "pt", name: "Tiếng Bồ Đào Nha" },
  { code: "it", name: "Tiếng Ý" },
  { code: "ru", name: "Tiếng Nga" },
  { code: "th", name: "Tiếng Thái" },
  { code: "id", name: "Tiếng Indonesia" },
  { code: "ms", name: "Tiếng Mã Lai" },
  { code: "tl", name: "Tiếng Philippines" },
  { code: "km", name: "Tiếng Khmer" },
  { code: "lo", name: "Tiếng Lào" },
  { code: "my", name: "Tiếng Myanmar" },
  { code: "hi", name: "Tiếng Hindi" },
  { code: "bn", name: "Tiếng Bengal" },
  { code: "ta", name: "Tiếng Tamil" },
  { code: "ne", name: "Tiếng Nepal" },
  { code: "ur", name: "Tiếng Urdu" },
  { code: "ar", name: "Tiếng Ả Rập" },
  { code: "fa", name: "Tiếng Ba Tư" },
  { code: "he", name: "Tiếng Do Thái" },
  { code: "tr", name: "Tiếng Thổ Nhĩ Kỳ" },
  { code: "nl", name: "Tiếng Hà Lan" },
  { code: "pl", name: "Tiếng Ba Lan" },
  { code: "uk", name: "Tiếng Ukraina" },
  { code: "cs", name: "Tiếng Séc" },
  { code: "sk", name: "Tiếng Slovak" },
  { code: "hu", name: "Tiếng Hungary" },
  { code: "ro", name: "Tiếng Romania" },
  { code: "bg", name: "Tiếng Bulgaria" },
  { code: "el", name: "Tiếng Hy Lạp" },
  { code: "sv", name: "Tiếng Thụy Điển" },
  { code: "da", name: "Tiếng Đan Mạch" },
  { code: "no", name: "Tiếng Na Uy" },
  { code: "fi", name: "Tiếng Phần Lan" },
  { code: "la", name: "Tiếng Latinh" },
];

const NAMES = new Map<string, string>([...LANGS.map((l) => [l.code, l.name] as [string, string]), ["iw", "Tiếng Do Thái"], ["zh", "Tiếng Trung"], ["fil", "Tiếng Philippines"]]);

export function langName(code: string | null | undefined): string {
  if (!code) return "";
  return NAMES.get(code) ?? NAMES.get(code.split("-")[0] ?? code) ?? code;
}

/** Mã giọng đọc của trình duyệt (SpeechSynthesis) cho từng ngôn ngữ. */
export function speechLang(code: string): string {
  const map: Record<string, string> = { iw: "he", zh: "zh-CN", tl: "fil-PH", no: "nb-NO" };
  return map[code] ?? code;
}

export type TranslateResult = { text: string; detected: string | null; engine: "google" | "mymemory" };

/** Gắn thêm hạn chót (ms) vào AbortSignal của người gọi. */
function withTimeout(signal: AbortSignal, ms: number): { signal: AbortSignal; done: () => void } {
  const ctrl = new AbortController();
  const onAbort = () => ctrl.abort();
  if (signal.aborted) ctrl.abort();
  else signal.addEventListener("abort", onAbort, { once: true });
  const timer = setTimeout(() => ctrl.abort(), ms);
  return {
    signal: ctrl.signal,
    done: () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", onAbort);
    },
  };
}

async function viaGoogle(text: string, from: string, to: string, signal: AbortSignal): Promise<TranslateResult> {
  const t = withTimeout(signal, 9000);
  try {
    const res = await fetch(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(from)}&tl=${encodeURIComponent(to)}&dt=t`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
      body: `q=${encodeURIComponent(text)}`,
      signal: t.signal,
    });
    if (!res.ok) throw new Error(`google_${res.status}`);
    const data = (await res.json()) as unknown;
    if (!Array.isArray(data) || !Array.isArray(data[0])) throw new Error("google_shape");
    const out = (data[0] as unknown[]).map((seg) => (Array.isArray(seg) && typeof seg[0] === "string" ? seg[0] : "")).join("");
    if (!out) throw new Error("google_empty");
    return { text: out, detected: typeof data[2] === "string" ? data[2] : null, engine: "google" };
  } finally {
    t.done();
  }
}

/** MyMemory chỉ nhận ~500 ký tự mỗi lần: cắt theo câu / dòng rồi nối lại. */
function chunk(text: string, max = 450): string[] {
  const parts = text.match(/[^.!?。！？\n]+[.!?。！？]*\n*|\n+/g) ?? [text];
  const out: string[] = [];
  let cur = "";
  const push = () => {
    if (cur) out.push(cur);
    cur = "";
  };
  for (const p of parts) {
    if (p.length > max) {
      push();
      for (let i = 0; i < p.length; i += max) out.push(p.slice(i, i + max));
    } else if (cur.length + p.length > max) {
      push();
      cur = p;
    } else cur += p;
  }
  push();
  return out;
}

const decodeEntities = (s: string) => s.replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

async function viaMyMemory(text: string, from: string, to: string, signal: AbortSignal): Promise<TranslateResult> {
  const pair = `${from === AUTO ? "Autodetect" : from}|${to}`;
  const pieces: string[] = [];
  for (const part of chunk(text)) {
    if (!part.trim()) {
      pieces.push(part);
      continue;
    }
    const t = withTimeout(signal, 9000);
    try {
      const res = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(part)}&langpair=${encodeURIComponent(pair)}`, { signal: t.signal });
      if (!res.ok) throw new Error(`mymemory_${res.status}`);
      const data = (await res.json()) as { responseStatus?: number | string; responseData?: { translatedText?: string } };
      const out = data.responseData?.translatedText;
      if (Number(data.responseStatus) !== 200 || typeof out !== "string") throw new Error("mymemory_bad");
      const trailing = part.match(/\n+$/)?.[0] ?? "";
      pieces.push(decodeEntities(out).replace(/\n+$/, "") + trailing);
    } finally {
      t.done();
    }
  }
  return { text: pieces.join(""), detected: null, engine: "mymemory" };
}

export async function translateText(text: string, from: string, to: string, signal: AbortSignal): Promise<TranslateResult> {
  const src = text.slice(0, MAX_CHARS);
  try {
    return await viaGoogle(src, from, to, signal);
  } catch (e) {
    if (signal.aborted) throw e;
    return await viaMyMemory(src, from, to, signal);
  }
}
