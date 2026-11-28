"use client";
import { Toaster as SonnerToaster } from "sonner";
export function Toaster(props: React.ComponentProps<typeof SonnerToaster>) { return <SonnerToaster richColors position="top-right" {...props}/>; }
