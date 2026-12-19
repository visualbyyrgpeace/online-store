const MAX_RAW_BYTES = 1_500_000; // tệp SVG tải lên tối đa
const MAX_CLEAN_CHARS = 480_000; // sau khi làm sạch (giữ gói chai nhẹ)

export type CleanSvg = { svg: string; aspect: number };

/**
 * Làm sạch SVG trước khi đưa vào gói chai: bỏ script / foreignObject / sự kiện on* / liên kết ra ngoài, bắt buộc có viewBox,
 * ép giãn đúng bằng khung (preserveAspectRatio="none"). SVG chỉ được hiển thị qua thẻ <img> nên không chạy được mã.
 */
export function cleanUvSvg(text: string): CleanSvg {
  if (text.length > MAX_RAW_BYTES) throw new Error("Tệp SVG quá lớn (tối đa 1,5 MB).");
  const doc = new DOMParser().parseFromString(text, "image/svg+xml");
  const root = doc.documentElement;
  if (!root || root.nodeName.toLowerCase() !== "svg" || doc.getElementsByTagName("parsererror").length) {
    throw new Error("Tệp không phải SVG hợp lệ.");
  }
  for (const el of Array.from(doc.querySelectorAll("script, foreignObject, iframe, object, embed, audio, video, animate, set, animateTransform, animateMotion"))) {
    el.remove();
  }
  for (const el of Array.from(doc.querySelectorAll("*"))) {
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      if (name.startsWith("on")) el.removeAttribute(attr.name);
      else if (name === "href" || name === "xlink:href") {
        const v = attr.value.trim().toLowerCase();
        if (!(v.startsWith("#") || v.startsWith("data:image/"))) el.removeAttribute(attr.name);
      }
    }
  }
  let vb = (root.getAttribute("viewBox") ?? "").trim().split(/[\s,]+/).map(Number);
  if (vb.length !== 4 || vb.some((n) => !Number.isFinite(n)) || vb[2]! <= 0 || vb[3]! <= 0) {
    const w = parseFloat(root.getAttribute("width") ?? "");
    const h = parseFloat(root.getAttribute("height") ?? "");
    if (!(w > 0 && h > 0)) throw new Error("SVG cần có viewBox (hoặc width và height).");
    vb = [0, 0, w, h];
  }
  root.setAttribute("viewBox", vb.join(" "));
  root.setAttribute("preserveAspectRatio", "none");
  root.removeAttribute("width");
  root.removeAttribute("height");
  if (!root.getAttribute("xmlns")) root.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  const svg = new XMLSerializer().serializeToString(root);
  if (svg.length > MAX_CLEAN_CHARS) throw new Error("SVG quá nặng, hãy đơn giản hoá đường vẽ rồi tải lại.");
  return { svg, aspect: vb[2]! / vb[3]! };
}

/** Tỉ lệ rộng / cao thật của SVG (theo viewBox, hoặc width / height). null nếu không đọc được. */
export function svgAspectFromText(text: string): number | null {
  const vb = /viewBox\s*=\s*["']\s*([-\d.eE+]+)[\s,]+([-\d.eE+]+)[\s,]+([-\d.eE+]+)[\s,]+([-\d.eE+]+)\s*["']/i.exec(text);
  if (vb) {
    const w = parseFloat(vb[3]!);
    const h = parseFloat(vb[4]!);
    if (w > 0 && h > 0) return w / h;
  }
  const w = parseFloat(/<svg[^>]*\swidth\s*=\s*["']([\d.]+)/i.exec(text)?.[1] ?? "");
  const h = parseFloat(/<svg[^>]*\sheight\s*=\s*["']([\d.]+)/i.exec(text)?.[1] ?? "");
  return w > 0 && h > 0 ? w / h : null;
}

/** Đọc tỉ lệ của SVG khung UV từ đường dẫn (blob: hoặc tệp trong /public). */
export async function fetchUvAspect(url: string): Promise<number | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    return svgAspectFromText(await res.text());
  } catch {
    return null;
  }
}
