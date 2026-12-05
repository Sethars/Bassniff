import type { Metadata } from "next";
import { ScrollEffects } from "@/components/scroll-effects";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Bassniff", template: "%s · Bassniff" },
  description: "AI co-formulator untuk studio parfum.",
  referrer: "no-referrer",
  icons: { icon: { url: "/bassniff-mark.png", type: "image/png" } },
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="id" data-scroll-behavior="smooth"><body><ScrollEffects/>{children}</body></html>;
}
