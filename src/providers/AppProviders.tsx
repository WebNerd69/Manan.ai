"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import { useEffect,useState, type ReactNode } from "react";
import { Toaster } from "@src/components/ui/sonner";
import { useChecklistSync } from "@src/lib/checklistSync";

function ChecklistSyncBridge({client}:{client:QueryClient}){
  useChecklistSync(client);
  useEffect(()=>{try{localStorage.removeItem("manan-today-checked");}catch{/* Legacy browser-only list checks are discarded when storage is unavailable. */}},[]);
  return null;
}

export function AppProviders({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 20_000, retry: 1, refetchOnWindowFocus: true,refetchOnReconnect:true } } }));
  return <QueryClientProvider client={client}><ChecklistSyncBridge client={client}/><ThemeProvider attribute="class" defaultTheme="system" enableSystem><>{children}<Toaster richColors position="top-center" /></></ThemeProvider></QueryClientProvider>;
}
