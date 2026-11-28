"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { apiRequest } from "@src/lib/apiClient";

export const UserSettingsSchema = z.object({
  outputLanguage: z.string(),
  timezone: z.string(),
  timezoneConfigured: z.boolean().optional(),
  spokenLanguages: z.array(z.string()),
  keyterms: z.array(z.string()),
});
export type UserSettings = z.infer<typeof UserSettingsSchema>;
const SettingsResponseSchema = z.object({ settings: UserSettingsSchema }).passthrough();
export const settingsQueryKey = ["settings"] as const;

export function useSettings() {
  return useQuery({
    queryKey: settingsQueryKey,
    queryFn: async () => (await apiRequest("/api/settings", SettingsResponseSchema)).settings,
  });
}

export function useSaveSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (update: Partial<UserSettings>) => (await apiRequest("/api/settings", SettingsResponseSchema, {
      method: "PATCH",
      body: JSON.stringify(update),
    })).settings,
    onSuccess(settings) {
      queryClient.setQueryData(settingsQueryKey, settings);
    },
  });
}
