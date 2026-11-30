"use client";

import { useState } from "react";
import { useSafeClerk, useSafeUser, useClerkConfigured } from "@src/providers/clerk-safe";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronDown, LogOut, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@src/components/ui/avatar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@src/components/ui/dropdown-menu";
import { Button } from "@src/components/ui/button";

export function UserMenu() {
  const configured = useClerkConfigured();
  if (!configured) return <span className="px-2 text-xs text-muted-foreground">Authentication key not set</span>;
  return <ConfiguredUserMenu />;
}

function ConfiguredUserMenu() {
  const { user } = useSafeUser();
  const clerk = useSafeClerk();
  const queryClient = useQueryClient();
  const [signingOut, setSigningOut] = useState(false);
  const name = user?.fullName ?? user?.primaryEmailAddress?.emailAddress ?? "Account";

  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    queryClient.clear();
    sessionStorage.removeItem("manan-transcript-draft");
    sessionStorage.removeItem("manan-session-expired");
    sessionStorage.removeItem("manan-chat-session");
    window.dispatchEvent(new Event("manan:signout"));
    try {
      await clerk.signOut({ redirectUrl: "/sign-in" });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not sign out.");
    } finally {
      setSigningOut(false);
    }
  }

  return <DropdownMenu>
    <DropdownMenuTrigger asChild><Button variant="ghost" className="gap-2 px-2" aria-label={`Account menu for ${name}`}><Avatar className="size-8"><AvatarImage src={user?.imageUrl} alt=""/><AvatarFallback><UserRound className="size-4"/></AvatarFallback></Avatar><span className="max-w-32 truncate text-xs">{user?.firstName ?? "Account"}</span><ChevronDown className="size-3.5"/></Button></DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="w-56">
      <div className="px-2 py-2"><p className="truncate text-sm font-medium">{name}</p><p className="truncate text-xs text-muted-foreground">{user?.primaryEmailAddress?.emailAddress}</p></div>
      <DropdownMenuSeparator/>
      <DropdownMenuItem onSelect={() => clerk.openUserProfile()}><UserRound className="mr-2 size-4"/>Manage account</DropdownMenuItem>
      <DropdownMenuItem disabled={signingOut} onSelect={() => void signOut()}><LogOut className="mr-2 size-4"/>{signingOut ? "Signing out…" : "Sign out"}</DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>;
}
