"use client";
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@src/lib/apiClient";
import { ClientDigestSchema } from "@src/types/digest";

export const digestQueryKey = (range: "today" | "week", timezone: string) => ["today-digest", range, timezone] as const;
export function fetchTodayDigest(range: "today" | "week", timezone: string) {
  return apiRequest(`/api/digest?range=${range}&tz=${encodeURIComponent(timezone)}`, ClientDigestSchema);
}
export function useTodayDigest(range: "today" | "week") {
  const timezone = typeof Intl === "undefined" ? "UTC" : Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  return useQuery({ queryKey: digestQueryKey(range, timezone), queryFn: () => fetchTodayDigest(range, timezone), staleTime: 60_000, refetchOnWindowFocus: true,refetchOnReconnect:true });
}
