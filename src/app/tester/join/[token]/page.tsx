import type { Metadata } from "next";
import { Tester } from "@/components/tester";

export const metadata: Metadata = { title: "Uji buta aroma", robots: { index: false, follow: false } };
export default async function TesterPage({ params }: { params: Promise<{ token: string }> }) {
  return <Tester token={(await params).token}/>;
}
