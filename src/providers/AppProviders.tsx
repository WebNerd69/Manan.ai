"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import { useState, type ReactNode } from "react";
import { Toaster } from "@src/components/ui/sonner";

export function AppProviders({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 20_000, retry: 1, refetchOnWindowFocus: false } } }));
  return <QueryClientProvider client={client}><ThemeProvider attribute="class" defaultTheme="system" enableSystem><>{children}<Toaster richColors position="top-center" /></></ThemeProvider></QueryClientProvider>;
}
