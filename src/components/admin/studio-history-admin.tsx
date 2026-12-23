"use client";

import { useState } from "react";
import { useQuery } from "@/hooks/use-query";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { listAdminStudioExports, type StudioExportMethod } from "@/services/studio-export-service";
import { formatDateTime } from "@/utils/labels";

const METHOD_LABEL: Record<StudioExportMethod, string> = { download: "Tải PNG", copy: "Sao chép", drag: "Kéo thả" };

export function StudioHistoryAdmin() {
  const [page, setPage] = useState(1);
  const state = useQuery(`admin-studio-exports:${page}`, () => listAdminStudioExports(page));
  const totalPages = state.status === "success" ? Math.max(1, Math.ceil(state.data.total / state.data.pageSize)) : 1;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Lịch sử xuất ảnh 3D</h1>
        <p className="mt-1 text-sm text-slate-500">Ghi lại mỗi lần tải, sao chép hoặc kéo thả ảnh từ 3D Studio.</p>
      </div>

      {state.status === "loading" && <div className="h-40 animate-pulse rounded-2xl bg-slate-200" aria-busy="true" />}
      {state.status === "error" && <ErrorState />}
      {state.status === "success" && state.data.total === 0 && <EmptyState title="Chưa có lượt xuất ảnh" description="Lượt xuất sẽ hiện ở đây khi có người lấy ảnh từ 3D Studio." />}
      {state.status === "success" && state.data.total > 0 && (
        <>
          <div className="flex items-center justify-between text-sm text-slate-500">
            <span>{state.data.total} lượt</span>
            <span>Trang {page}/{totalPages}</span>
          </div>
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="stack-table w-full min-w-[680px] text-left text-sm">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="whitespace-nowrap p-3 font-medium">Thời điểm</th>
                  <th className="p-3 font-medium">Người xuất</th>
                  <th className="p-3 font-medium">Mẫu chai</th>
                  <th className="p-3 font-medium">Cách lấy ảnh</th>
                  <th className="p-3 font-medium">Ảnh</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {state.data.items.map((item) => (
                  <tr key={item.id}>
                    <td data-label="Thời điểm" className="whitespace-nowrap p-3">{formatDateTime(item.created_at)}</td>
                    <td data-label="Người xuất" className="p-3">
                      <span className="font-medium text-slate-900">{item.user_id ? item.member_name || "Thành viên" : "Khách (chưa đăng nhập)"}</span>
                      {item.email && <span className="block break-all text-xs text-slate-500">{item.email}</span>}
                    </td>
                    <td data-label="Mẫu chai" className="p-3">{item.model_name}</td>
                    <td data-label="Cách lấy ảnh" className="whitespace-nowrap p-3">{METHOD_LABEL[item.method]}</td>
                    <td data-label="Ảnh" className="whitespace-nowrap p-3 text-slate-600">{item.size_px} px{item.transparent ? ", nền trong suốt" : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" disabled={page <= 1} onClick={() => setPage((current) => current - 1)} className="rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:opacity-40">Trước</button>
            <button type="button" disabled={page >= totalPages} onClick={() => setPage((current) => current + 1)} className="rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:opacity-40">Sau</button>
          </div>
        </>
      )}
    </div>
  );
}
