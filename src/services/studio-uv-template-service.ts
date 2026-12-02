import { createClient } from "@/lib/supabase/client";

const MAX_RAW_BYTES = 1_500_000; // tệp SVG tải lên tối đa
const MAX_CLEAN_CHARS = 480_000; // sau khi làm sạch (DB giới hạn 500 000)

export type CleanSvg = { svg: string; aspect: number };

/**
 * Làm sạch SVG trước khi lưu: bỏ script / foreignObject / sự kiện on* / liên kết ra ngoài, bắt buộc có viewBox,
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

/** Ai cũng đọc được. Chưa có khung hoặc chưa chạy migration thì trả về null (không làm hỏng Studio). */
export async function getUvTemplate(modelId: string): Promise<string | null> {
  const { data, error } = await createClient().from("studio_uv_templates").select("svg").eq("model_id", modelId).maybeSingle();
  if (error) return null;
  return (data as { svg: string } | null)?.svg ?? null;
}

/** UI guard ở nơi gọi (isStudioAdmin); quyền thật nằm ở RLS. */
export async function saveUvTemplate(modelId: string, svg: string): Promise<void> {
  const { error } = await createClient().from("studio_uv_templates").upsert({ model_id: modelId, svg }, { onConflict: "model_id" });
  if (error) throw error;
}

export async function deleteUvTemplate(modelId: string): Promise<void> {
  const { error } = await createClient().from("studio_uv_templates").delete().eq("model_id", modelId);
  if (error) throw error;
}
