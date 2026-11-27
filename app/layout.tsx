import type { Metadata, Viewport } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import "@src/styles/globals.css";
import { AppProviders } from "@src/providers/AppProviders";

export const metadata: Metadata = { title: { default: "Manan — useful notes from conversations", template: "%s · Manan" }, description: "Turn conversations into notes you can return to.", manifest: "/manifest.webmanifest" };
export const viewport: Viewport = { themeColor: "#f8f8fa", width: "device-width", initialScale: 1, viewportFit: "cover" };
export const dynamic = "force-dynamic";

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <ClerkProvider><html lang="en" suppressHydrationWarning><body><AppProviders>{children}</AppProviders></body></html></ClerkProvider>;
}
