"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
    BookOpenText,
    CalendarDays,
    Home,
    Mic,
    Settings,
    SunMoon,
    Plus,
    ChevronDown,
} from "lucide-react";
import { useState } from "react";
import { useTheme } from "next-themes";
import { cn } from "@src/lib/utils";
import { Button } from "@src/components/ui/button";
import { OfflineBanner } from "@src/components/feedback/OfflineBanner";
import { RunTracker } from "@src/components/layout/RunTracker";
import { UserMenu } from "@src/components/layout/UserMenu";
import { useChatSessions } from "@src/hooks/useChat";
import { SetupBanner } from "@src/components/feedback/SetupBanner";
import type { Feature } from "@/app/config/features.config";
import { useClerkConfigured } from "@src/providers/clerk-safe";
import { useQueryClient } from "@tanstack/react-query";
import { prefetchChatMessages } from "@src/hooks/useChat";

const links = [
    { href: "/dashboard", label: "Dashboard", icon: Home },
    { href: "/record", label: "Record", icon: Mic },
    { href: "/reminders", label: "Reminders", icon: CalendarDays },
    { href: "/settings", label: "Settings", icon: Settings },
];

export function AppShell({ children, features }: { children: React.ReactNode; features: Record<Feature, { configured: boolean; envVars: readonly string[] }> }) {
    const pathname = usePathname();
    const clerkConfigured = useClerkConfigured();
    const searchParams = useSearchParams();
    const sessions = useChatSessions(clerkConfigured);
    const queryClient = useQueryClient();
    const [recentsOpen, setRecentsOpen] = useState(pathname === "/chat");
    const { setTheme, theme } = useTheme();
    return (
        <div className="min-h-dvh bg-background text-foreground md:flex">
            <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r bg-card p-5 md:flex">
                <Link
                    href="/dashboard"
                    className="mb-10 flex items-center gap-2 text-lg font-semibold"
                >
                    <BookOpenText className="size-5" /> Manan
                </Link>
                <nav className="space-y-3">
                    {links.slice(0, 2).map(({ href, label, icon: Icon }) => (
                        <Link
                            key={href}
                            href={href}
                            className={cn(
                                "flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm text-muted-foreground hover:bg-accent hover:text-foreground ",
                                pathname === href && "bg-accent text-foreground",
                            )}
                        >
                            <Icon className="size-4" />
                            {label}
                        </Link>
                    ))}
                    <Link
                        href="/chat?new=1"
                        className={cn(
                            "flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm text-muted-foreground hover:bg-accent hover:text-foreground",
                            pathname === "/chat" && !searchParams.get("session") && "bg-accent text-foreground",
                        )}
                    >
                        <Plus className="size-4" />
                        New chat
                    </Link>
                    <button
                        type="button"
                        aria-expanded={recentsOpen}
                        onClick={() => setRecentsOpen(!recentsOpen)}
                        className="flex min-h-11 w-full items-center justify-between rounded-lg px-3 text-sm text-muted-foreground hover:bg-accent hover:text-foreground"
                    >
                        <span>Recents</span>
                        <ChevronDown
                            className={cn(
                                "size-4 transition-transform",
                                recentsOpen && "rotate-180",
                            )}
                        />
                    </button>
                    {recentsOpen && (
                        <div className="max-h-64 space-y-1 overflow-y-auto pl-2">
                            {!clerkConfigured ? (
                                <p className="px-3 py-2 text-xs text-muted-foreground">Authentication key not set</p>
                            ) : sessions.isPending ? (
                                <p className="px-3 py-2 text-xs text-muted-foreground">
                                    Loading chats…
                                </p>
                            ) : sessions.isError ? (
                                <p className="px-3 py-2 text-xs text-destructive">
                                    Couldn’t load chats.
                                </p>
                            ) : !sessions.data.sessions.length ? (
                                <p className="px-3 py-2 text-xs text-muted-foreground">
                                    No recent chats
                                </p>
                            ) : (
                                sessions.data.sessions.map((item) => (
                                    <Link
                                        key={item.sessionId}
                                        href={`/chat?session=${encodeURIComponent(item.sessionId)}`}
                                        title={item.lastMessagePreview || item.title}
                                        onPointerEnter={() => void prefetchChatMessages(queryClient, item.sessionId)}
                                        onTouchStart={() => void prefetchChatMessages(queryClient, item.sessionId)}
                                        className={cn(
                                            "block truncate rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-accent hover:text-foreground",
                                            pathname === "/chat" && searchParams.get("session") === item.sessionId && "bg-accent text-foreground",
                                        )}
                                    >
                                        {item.title}
                                    </Link>
                                ))
                            )}
                        </div>
                    )}
                    {links.slice(2).map(({ href, label, icon: Icon }) => (
                        <Link
                            key={href}
                            href={href}
                            className={cn(
                                "flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm text-muted-foreground hover:bg-accent hover:text-foreground",
                                pathname === href && "bg-accent text-foreground",
                            )}
                        >
                            <Icon className="size-4" />
                            {label}
                        </Link>
                    ))}
                </nav>
                <div className="mt-auto flex items-center justify-between border-t pt-4">
                    <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Toggle theme"
                        onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
                    >
                        <SunMoon className="size-4" />
                    </Button>
                    <UserMenu />
                </div>
            </aside>
            <main className="min-w-0 flex-1 pb-20 md:pb-0">
                <header className="flex min-h-14 items-center justify-between border-b px-4 md:hidden">
                    <Link
                        href="/dashboard"
                        className="flex items-center gap-2 text-sm font-semibold"
                    >
                        <BookOpenText className="size-4" />
                        Manan
                    </Link>
                    <div className="flex items-center gap-1">
                        <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Toggle theme"
                            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
                        >
                            <SunMoon className="size-4" />
                        </Button>
                        <UserMenu />
                    </div>
                </header>
                <OfflineBanner />
                <div className="px-4 pt-4 md:px-8"><SetupBanner features={features} /></div>
                <RunTracker />
                {children}
            </main>
            <nav
                aria-label="Main navigation"
                className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t bg-background/95 p-1 pb-[max(env(safe-area-inset-bottom),0.25rem)] md:hidden"
            >
                <Link
                    href="/chat?new=1"
                    className="flex min-h-12 flex-col items-center justify-center gap-1 rounded-md text-[10px] text-muted-foreground"
                >
                    <Plus className="size-4" />
                    <span>New chat</span>
                </Link>
                {links.map(({ href, label, icon: Icon }) => (
                    <Link
                        key={href}
                        href={href}
                        className={cn(
                            "flex min-h-12 flex-col items-center justify-center gap-1 rounded-md text-[10px] text-muted-foreground",
                            pathname === href && "text-primary",
                        )}
                    >
                        <Icon className="size-4" />
                        <span>{label}</span>
                    </Link>
                ))}
            </nav>
        </div>
    );
}
