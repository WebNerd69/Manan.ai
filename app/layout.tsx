import type { Metadata, Viewport } from "next";
import { Geist, Noto_Sans_Bengali, Noto_Sans_Devanagari } from "next/font/google";
import { ClerkProvider } from "@clerk/nextjs";
import "@src/styles/globals.css";
import { AppProviders } from "@src/providers/AppProviders";

export const metadata: Metadata = { title: { default: "Manan — useful notes from conversations", template: "%s · Manan" }, description: "Turn conversations into notes you can return to.", manifest: "/manifest.webmanifest" };
export const viewport: Viewport = { themeColor: "#f8f8fa", width: "device-width", initialScale: 1, viewportFit: "cover" };
export const dynamic = "force-dynamic";

const geist = Geist({ subsets: ["latin"], display: "swap", variable: "--font-geist" });
const notoBengali = Noto_Sans_Bengali({ subsets: ["bengali"], display: "swap", variable: "--font-bengali" });
const notoDevanagari = Noto_Sans_Devanagari({ subsets: ["devanagari"], display: "swap", variable: "--font-devanagari" });

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <ClerkProvider><html lang="en" className={`${geist.variable} ${notoBengali.variable} ${notoDevanagari.variable}`} suppressHydrationWarning><body suppressHydrationWarning><AppProviders>{children}</AppProviders></body></html></ClerkProvider>;
}
