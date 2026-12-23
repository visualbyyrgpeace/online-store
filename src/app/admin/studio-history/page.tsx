import type { Metadata } from "next";
import { StudioHistoryAdmin } from "@/components/admin/studio-history-admin";

export const metadata: Metadata = { title: "Lịch sử xuất ảnh 3D" };

export default function Page() {
  return <StudioHistoryAdmin />;
}
