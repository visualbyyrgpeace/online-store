import type { Metadata } from "next";
import { EnglishGrammar } from "@/components/english-grammar";

export const metadata: Metadata = { title: "Công thức tiếng Anh" };

export default function EnglishGrammarPage() {
  return <EnglishGrammar />;
}
