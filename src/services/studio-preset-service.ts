import { createClient } from "@/lib/supabase/client";

/** Nhóm trong thư viện vật liệu của 3D Studio. */
export type PresetCategory = "water" | "plastic" | "glass" | "cap";

export const PRESET_CATEGORIES: { id: PresetCategory; label: string }[] = [
  { id: "water", label: "Nước" },
  { id: "plastic", label: "Nhựa" },
  { id: "glass", label: "Thủy tinh" },
  { id: "cap", label: "Nắp" },
];

export type StudioPreset = {
  id: string;
  category: PresetCategory;
  name: string;
  data: Record<string, unknown>;
  sort_order: number;
};

const COLUMNS = "id, category, name, data, sort_order";

/** Ai cũng đọc được (RLS cho phép). Sắp theo thứ tự rồi theo ngày tạo. */
export async function listStudioPresets(): Promise<StudioPreset[]> {
  const { data, error } = await createClient()
    .from("studio_material_presets")
    .select(COLUMNS)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true })
    .limit(500);
  if (error) throw error;
  return (data ?? []) as StudioPreset[];
}

/** UI guard thôi: quyền thật nằm ở RLS (is_admin()). */
export async function isStudioAdmin(): Promise<boolean> {
  const { data, error } = await createClient().rpc("is_admin");
  if (error) return false;
  return data === true;
}

/**
 * Lưu vào thư viện. Cùng tên trong cùng nhóm thì ghi đè (giữ nguyên vị trí); tên mới thì thêm vào cuối.
 * Trả về { replaced } để giao diện báo "đã cập nhật" hay "đã thêm".
 */
export async function saveStudioPreset(
  category: PresetCategory,
  name: string,
  data: Record<string, unknown>,
): Promise<{ replaced: boolean }> {
  const supabase = createClient();
  const clean = name.trim().slice(0, 60);
  const { data: existing, error: findErr } = await supabase
    .from("studio_material_presets")
    .select("id, name")
    .eq("category", category)
    .ilike("name", clean.replace(/[%_\\]/g, "\\$&"))
    .limit(1);
  if (findErr) throw findErr;
  const hit = (existing as { id: string; name: string }[] | null)?.find((r) => r.name.trim().toLowerCase() === clean.toLowerCase());
  if (hit) {
    const { error } = await supabase.from("studio_material_presets").update({ name: clean, data }).eq("id", hit.id);
    if (error) throw error;
    return { replaced: true };
  }
  const { data: last } = await supabase
    .from("studio_material_presets")
    .select("sort_order")
    .eq("category", category)
    .order("sort_order", { ascending: false })
    .limit(1);
  const next = ((last as { sort_order: number }[] | null)?.[0]?.sort_order ?? 0) + 1;
  const { error } = await supabase.from("studio_material_presets").insert({ category, name: clean, data, sort_order: next });
  if (error) throw error;
  return { replaced: false };
}

export async function renameStudioPreset(id: string, name: string): Promise<void> {
  const { error } = await createClient().from("studio_material_presets").update({ name: name.trim().slice(0, 60) }).eq("id", id);
  if (error) throw error;
}

export async function deleteStudioPreset(id: string): Promise<void> {
  const { error } = await createClient().from("studio_material_presets").delete().eq("id", id);
  if (error) throw error;
}
