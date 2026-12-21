"use client";

import { AuthGate } from "@/components/auth-gate";
import { FishTank } from "@/components/fish-tank";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { useQuery } from "@/hooks/use-query";
import { getMyRole } from "@/services/admin-order-service";

/** Tạm ẩn: chỉ admin xem được Fish Tank. */
export function FishAdminOnly() {
  return <AuthGate>{(userId) => <RoleGate userId={userId} />}</AuthGate>;
}

function RoleGate({ userId }: { userId: string }) {
  const role = useQuery(`role:${userId}`, () => getMyRole(userId));

  if (role.status === "loading") return <div className="h-64 animate-pulse rounded-2xl bg-neutral-200" aria-busy="true" />;
  if (role.status === "error") return <ErrorState />;
  if (role.data !== "admin") {
    return <EmptyState title="Bạn không có quyền truy cập" description="Trang này đang tạm ẩn." href="/" actionLabel="Về trang chủ" />;
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-2xl font-semibold">Fish Tank</h1>
      <FishTank large />
      <p className="text-sm text-slate-600">
        Độ no giảm dần theo thời gian, sau 24 giờ không ăn thì cá đói hẳn. Mỗi lần cho ăn tăng 25%.
      </p>
    </div>
  );
}
