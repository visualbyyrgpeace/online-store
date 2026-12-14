import type { Metadata } from "next";
import { DomainGuard } from "@/components/domain-guard";
import { Studio3DUtility } from "@/components/studio-3d-utility";

export const metadata: Metadata = { title: "3D Studio" };

export default function Studio3DPage() {
  return (
    <DomainGuard>
      <Studio3DUtility />
    </DomainGuard>
  );
}
