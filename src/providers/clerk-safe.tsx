"use client";

import { createContext, useContext, type ReactNode } from "react";
import { useAuth, useClerk, useUser } from "@clerk/nextjs";
import type { Feature } from "@/app/config/features.config";

const ClerkConfiguredContext = createContext<boolean | undefined>(undefined);
type FeatureFlags = Record<Feature, { configured: boolean; envVars: readonly string[] }>;
const FeatureFlagsContext = createContext<FeatureFlags | undefined>(undefined);
export function ClerkConfiguredProvider({ configured, features, children }: { configured: boolean; features: FeatureFlags; children: ReactNode }) {
  return <ClerkConfiguredContext.Provider value={configured}><FeatureFlagsContext.Provider value={features}>{children}</FeatureFlagsContext.Provider></ClerkConfiguredContext.Provider>;
}
export function useClerkConfigured() { return useContext(ClerkConfiguredContext) ?? true; }
export function useFeatureConfigured(feature: Feature) { return useContext(FeatureFlagsContext)?.[feature]?.configured ?? false; }

export function useSafeAuth() {
  const configured = useContext(ClerkConfiguredContext) ?? false;
  if (configured) return useAuth();
  return { isLoaded: true, isSignedIn: false, userId: null, sessionId: null, getToken: async () => null } as ReturnType<typeof useAuth>;
}
export function useSafeUser() {
  const configured = useContext(ClerkConfiguredContext) ?? false;
  if (configured) return useUser();
  return { isLoaded: true, isSignedIn: false, user: null } as ReturnType<typeof useUser>;
}
export function useSafeClerk() {
  const configured = useContext(ClerkConfiguredContext) ?? false;
  if (configured) return useClerk();
  return { signOut: async () => undefined, openUserProfile: () => undefined } as ReturnType<typeof useClerk>;
}
