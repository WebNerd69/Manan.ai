"use client";
import { createContext, useContext, useMemo, useState } from "react";
import { PanelLeft } from "lucide-react";
import { cn } from "@src/lib/utils";
import { Button } from "@src/components/ui/button";

type SidebarContextValue = { open: boolean; setOpen: (value: boolean) => void };
const SidebarContext = createContext<SidebarContextValue | undefined>(undefined);
export function SidebarProvider({ children, defaultOpen = true, className }: React.HTMLAttributes<HTMLDivElement> & { defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const value = useMemo(() => ({ open, setOpen }), [open]);
  return <SidebarContext.Provider value={value}><div className={cn("flex min-h-svh w-full", className)}>{children}</div></SidebarContext.Provider>;
}
function useSidebar() { const value = useContext(SidebarContext); if (!value) throw new Error("Sidebar components must be within SidebarProvider"); return value; }
export function Sidebar({ className, children, ...props }: React.HTMLAttributes<HTMLElement>) { const { open } = useSidebar(); return <aside data-state={open ? "expanded" : "collapsed"} className={cn("hidden shrink-0 flex-col border-r bg-card transition-[width] md:flex", open ? "w-64" : "w-16", className)} {...props}>{children}</aside>; }
export const SidebarInset = ({ className, ...props }: React.HTMLAttributes<HTMLElement>) => <main className={cn("min-w-0 flex-1", className)} {...props}/>;
export function SidebarTrigger({ className, ...props }: React.ComponentProps<typeof Button>) { const { open, setOpen } = useSidebar(); return <Button variant="ghost" size="icon" aria-label={open ? "Collapse sidebar" : "Expand sidebar"} onClick={() => setOpen(!open)} className={className} {...props}><PanelLeft className="size-4"/></Button>; }
export const SidebarHeader = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => <div className={cn("flex items-center gap-2 p-3", className)} {...props}/>;
export const SidebarFooter = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => <div className={cn("mt-auto flex items-center gap-2 border-t p-3", className)} {...props}/>;
export const SidebarContent = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => <div className={cn("min-h-0 flex-1 overflow-auto p-2", className)} {...props}/>;
export const SidebarGroup = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => <section className={cn("py-2", className)} {...props}/>;
export const SidebarGroupLabel = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => <h2 className={cn("px-2 py-1.5 text-xs font-medium text-muted-foreground", className)} {...props}/>;
export const SidebarGroupContent = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => <div className={cn("space-y-1", className)} {...props}/>;
export const SidebarMenu = ({ className, ...props }: React.HTMLAttributes<HTMLUListElement>) => <ul className={cn("space-y-1", className)} {...props}/>;
export const SidebarMenuItem = ({ className, ...props }: React.HTMLAttributes<HTMLLIElement>) => <li className={className} {...props}/>;
export const SidebarMenuButton = ({ className, isActive, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { isActive?: boolean }) => <button className={cn("flex min-h-10 w-full items-center gap-2 rounded-md px-2 text-left text-sm hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", isActive && "bg-accent font-medium", className)} {...props}/>;
