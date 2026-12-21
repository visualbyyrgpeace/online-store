import type { Metadata } from "next";
import { FishAdminOnly } from "@/components/fish-admin-only";

export const metadata: Metadata = { title: "Fish Tank", robots: { index: false, follow: false } };

export default function Page() {
  return <FishAdminOnly />;
}
