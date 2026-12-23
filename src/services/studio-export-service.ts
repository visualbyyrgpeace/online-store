import { createClient } from "@/lib/supabase/client";

export type StudioExportMethod = "download" | "copy" | "drag";

export type AdminStudioExportRow = {
  id: number;
  created_at: string;
  user_id: string | null;
  member_name: string | null;
  email: string | null;
  model_name: string;
  method: StudioExportMethod;
  size_px: number;
  transparent: boolean;
  total_count: number;
};

const PAGE_SIZE = 50;

/** Ghi nhật ký ở chế độ nền: lỗi mạng hay database không được làm hỏng việc xuất ảnh. */
export async function recordStudioExport(entry: { modelName: string; method: StudioExportMethod; size: number; transparent: boolean }): Promise<void> {
  try {
    const { error } = await createClient().rpc("log_studio_export", {
      p_model_name: entry.modelName,
      p_method: entry.method,
      p_size_px: entry.size,
      p_transparent: entry.transparent,
    });
    if (error) console.warn(error);
  } catch (err) {
    console.warn(err);
  }
}

export async function listAdminStudioExports(page: number) {
  const { data, error } = await createClient().rpc("admin_list_studio_exports", { p_page: page, p_page_size: PAGE_SIZE });
  if (error) throw error;
  const items = (data ?? []) as AdminStudioExportRow[];
  return { items, total: Number(items[0]?.total_count ?? 0), pageSize: PAGE_SIZE };
}
