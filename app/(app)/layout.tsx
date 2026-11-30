import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { AppShell } from "@src/components/layout/AppShell";
import { featureStatus, isConfigured } from "@/app/config/features.config";

export default async function ProtectedLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  if (isConfigured("clerk")) {
    const { userId } = await auth();
    if (!userId) redirect("/sign-in");
  }
  return <AppShell features={featureStatus()}>{children}</AppShell>;
}
