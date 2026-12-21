import type { Metadata } from "next";
import { FishTank } from "@/components/fish-tank";

export const metadata: Metadata = { title: "Nuôi cá" };

export default function Page() {
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-2xl font-semibold">Nuôi cá</h1>
      <FishTank large />
      <p className="text-sm text-slate-600">
        Độ no giảm dần theo thời gian, sau 24 giờ không ăn thì cá đói hẳn. Mỗi lần cho ăn tăng 25%.
      </p>
    </div>
  );
}
