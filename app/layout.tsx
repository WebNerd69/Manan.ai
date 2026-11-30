import type { Metadata, Viewport } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import "@src/styles/globals.css";
import { AppProviders } from "@src/providers/AppProviders";
import { featureStatus, isConfigured } from "@/app/config/features.config";

export const metadata: Metadata = { title: { default: "Manan AI — useful notes from conversations", template: "%s · Manan AI" }, description: "Turn conversations into useful notes, research and next steps with Manan AI.", manifest: "/manifest.webmanifest" };
export const viewport: Viewport = { themeColor: "#f8f8fa", width: "device-width", initialScale: 1, viewportFit: "cover" };
export const dynamic = "force-dynamic";

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const clerkConfigured = isConfigured("clerk");
  const publishableKey = clerkConfigured ? process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY : undefined;
  const content = <html lang="en" suppressHydrationWarning><body suppressHydrationWarning><AppProviders clerkConfigured={clerkConfigured} features={featureStatus()}>{children}</AppProviders></body></html>;
  return clerkConfigured ? <ClerkProvider publishableKey={publishableKey}>{content}</ClerkProvider> : content;
}
