import type { Metadata } from "next";
import { preload } from "react-dom";
import { DomainGuard } from "@/components/domain-guard";
import { Studio3DUtility } from "@/components/studio-3d-utility";
import { DEFAULT_HDRI, STUDIO_MODELS } from "@/lib/studio-3d-catalog";
import { VIEWER_SRC } from "@/lib/studio-3d";

export const metadata: Metadata = { title: "3D Studio" };

export default function Studio3DPage() {
  // Bảo trình duyệt tải sớm những thứ chắc chắn cần (ngay khi nhận HTML, không đợi React chạy):
  // bộ viewer, ánh sáng HDRI và mẫu chai đầu tiên. Các lệnh fetch() trong studio-3d.ts dùng lại đúng các tệp này.
  preload(VIEWER_SRC, { as: "script" });
  preload(DEFAULT_HDRI.url, { as: "fetch", crossOrigin: "anonymous" });
  const first = STUDIO_MODELS[0];
  if (first) {
    preload(first.glb, { as: "fetch", crossOrigin: "anonymous" });
    preload(first.config, { as: "fetch", crossOrigin: "anonymous" });
  }
  return (
    <DomainGuard>
      <Studio3DUtility />
    </DomainGuard>
  );
}
