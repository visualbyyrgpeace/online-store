import type { Metadata } from "next";
import { EnglishUtility } from "@/components/english-utility";

export const metadata: Metadata = { title: "Học tiếng Anh" };

export default function EnglishPage() {
  return <EnglishUtility />;
}
