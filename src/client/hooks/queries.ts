import { apiClient, fetchJson } from "@client/lib/api";
import type { ChartInterval } from "@client/lib/utils";
import type { Role, SettingsInput } from "@shared/schemas";
import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import DataLoader from "dataloader";
import type { InferResponseType } from "hono/client";

export function useEmojiRankings(season: number) {
  const seasonParam = season.toString();
  return useQuery({
    queryKey: ["stats", "rankings", "emojis", season],
    queryFn: async () => {
      const res = await apiClient.api.rankings.emojis.$get({
        query: { season: seasonParam },
      });
      return fetchJson(res);
    },
  });
}

export function useUserRankings(season: number) {
  const seasonParam = season.toString();
  return useQuery({
    queryKey: ["stats", "rankings", "users", season],
    queryFn: async () => {
      const res = await apiClient.api.rankings.users.$get({
        query: { limit: "10", season: seasonParam },
      });
      return fetchJson(res);
    },
  });
}

export function useEmojiUsers(emoji: string, season: number) {
  const seasonParam = season.toString();
  return useQuery({
    queryKey: ["stats", "emojis", emoji, "users", season],
    queryFn: async () => {
      const res = await apiClient.api.emojis.users.$get({
        query: { ids: emoji, season: seasonParam },
      });
      const byEmoji = await fetchJson(res);
      return byEmoji[emoji] ?? [];
    },
  });
}

export function useUserEmojis(userId: string, season: number) {
  const seasonParam = season.toString();
  return useQuery({
    queryKey: ["stats", "users", userId, "emojis", season],
    queryFn: async () => {
      const res = await apiClient.api.users.emojis.$get({
        query: { ids: userId, season: seasonParam },
      });
      const byUser = await fetchJson(res);
      return byUser[userId] ?? { user: null, emojis: [] };
    },
  });
}

export function useEmojiTrends(season: number, interval: ChartInterval) {
  const seasonParam = season.toString();
  return useQuery({
    queryKey: ["stats", "analytics", "emoji-trends", season, interval],
    queryFn: async () => {
      const res = await apiClient.api.analytics["emoji-trends"].$get({
        query: { period: interval, season: seasonParam },
      });
      return fetchJson(res);
    },
  });
}

export function useUserTrends(season: number, interval: ChartInterval) {
  const seasonParam = season.toString();
  return useQuery({
    queryKey: ["stats", "analytics", "user-trends", season, interval],
    queryFn: async () => {
      const res = await apiClient.api.analytics["user-trends"].$get({
        query: { period: interval, season: seasonParam },
      });
      return fetchJson(res);
    },
  });
}

export function useCategoryData(season: number) {
  const seasonParam = season.toString();
  return useQuery({
    queryKey: ["stats", "rankings", "emojis", season, { limit: 200 }],
    queryFn: async () => {
      const res = await apiClient.api.rankings.emojis.$get({
        query: { limit: "200", season: seasonParam },
      });
      return fetchJson(res);
    },
  });
}

export function useParrotEmojis() {
  return useQuery({
    queryKey: ["stats", "emojis", "parrots"],
    queryFn: async () => {
      const res = await apiClient.api.emojis.parrots.$get();
      return fetchJson(res);
    },
    staleTime: 5 * 60_000,
  });
}

export type EmojiProfile = InferResponseType<
  typeof apiClient.api.emojis.profiles.$get,
  200
>[string];

const profileLoader = new DataLoader<string, EmojiProfile>(
  async (ids) => {
    const res = await apiClient.api.emojis.profiles.$get({
      query: { ids: ids.join(",") },
    });
    const byId = await fetchJson(res);
    return ids.map((id) => byId[id] ?? new Error(`No profile for emoji "${id}"`));
  },
  // DataLoader only coalesces same-tick loads; TanStack Query owns caching.
  // maxBatchSize keeps a full batch under D1's 100-bound-parameter cap.
  { cache: false, maxBatchSize: 90 },
);

export function useEmojiProfile(id: string) {
  return useQuery({
    queryKey: ["stats", "emojis", "profile", id],
    queryFn: () => profileLoader.load(id),
  });
}

export function useSlackCustomEmojis() {
  return useQuery({
    queryKey: ["stats", "emojis", "map"],
    queryFn: async () => {
      const res = await apiClient.api.emojis.$get();
      return fetchJson(res);
    },
    staleTime: 5 * 60_000,
  });
}

export function useMetadata() {
  return useQuery({
    queryKey: ["stats", "metadata"],
    queryFn: async () => {
      const res = await apiClient.api.metadata.$get();
      return fetchJson(res);
    },
  });
}

export type Me = InferResponseType<typeof apiClient.api.me.$get, 200>;

// Shared with the router guards (_authed, /admin), which resolve identity via
// queryClient.ensureQueryData so navigations reuse the cache instead of refetching.
export const meQueryOptions = queryOptions({
  queryKey: ["me"],
  queryFn: async () => {
    const res = await apiClient.api.me.$get();
    return fetchJson(res);
  },
});

export function useMe() {
  return useQuery(meQueryOptions);
}

export type AdminUser = InferResponseType<typeof apiClient.api.admin.users.$get, 200>[number];

export function useAdminUsers() {
  return useQuery({
    queryKey: ["admin", "users"],
    queryFn: async () => {
      const res = await apiClient.api.admin.users.$get();
      return fetchJson(res);
    },
  });
}

export function useSetRoleOverride() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { userId: string; roleOverride: Role | null }) => {
      const res = await apiClient.api.admin.users[":userId"].$patch({
        param: { userId: input.userId },
        json: { roleOverride: input.roleOverride },
      });
      return fetchJson(res);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "users"] });
      void queryClient.invalidateQueries({ queryKey: ["me"] });
    },
  });
}

export function useAdminSettings() {
  return useQuery({
    queryKey: ["admin", "settings"],
    queryFn: async () => {
      const res = await apiClient.api.admin.settings.$get();
      return fetchJson(res);
    },
  });
}

export function useSaveAdminSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: SettingsInput) => {
      const res = await apiClient.api.admin.settings.$put({ json: input });
      return fetchJson(res);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "settings"] });
    },
  });
}
