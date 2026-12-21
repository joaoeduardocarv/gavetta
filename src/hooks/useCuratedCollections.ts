import { useMemo } from "react";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useDrawers } from "@/contexts/DrawerContext";
import { extractTmdbInfoFromId } from "@/lib/contentNormalizer";
import { getMovieDetails, getTMDBImageUrl, getTVDetails } from "@/lib/tmdb";

export interface CollectionItem {
  key: string; // "movie-1726"
  mediaType: "movie" | "tv";
  tmdbId: number;
  title: string;
  posterUrl: string | null;
  position: number;
}

export interface CuratedCollection {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  items: CollectionItem[];
  isFollowing: boolean;
  watchedCount: number;
}

/** Chave canônica de um título ("movie-123" / "tv-456"), ou null. */
export function titleKey(contentId: string): string | null {
  const info = extractTmdbInfoFromId(contentId);
  return info ? `${info.mediaType}-${info.tmdbId}` : null;
}

export function collectionProgress(items: CollectionItem[], watchedKeys: Set<string>): number {
  return items.reduce((n, item) => (watchedKeys.has(item.key) ? n + 1 : n), 0);
}

const COLLECTIONS_KEY = "curated-collections";

/** Coleções Gavetta publicadas, com o progresso do usuário e se ele segue cada uma. */
export function useCuratedCollections(enabled = true) {
  const { user } = useAuth();
  const { getDrawerContents } = useDrawers();
  const userId = user?.id;

  const query = useQuery({
    queryKey: [COLLECTIONS_KEY, userId],
    enabled: enabled && !!userId,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const [drawers, items, follows] = await Promise.all([
        supabase.from("curated_drawers").select("id,slug,name,description,sort_order").eq("is_published", true).order("sort_order"),
        supabase.from("curated_drawer_items").select("drawer_id,media_type,tmdb_id,title,poster_url,position").order("position"),
        supabase.from("curated_drawer_follows").select("drawer_id"),
      ]);
      if (drawers.error) throw drawers.error;
      if (items.error) throw items.error;
      if (follows.error) throw follows.error;
      return { drawers: drawers.data, items: items.data, follows: follows.data };
    },
  });

  const watched = getDrawerContents("watched");
  const watchedKeys = useMemo(
    () => new Set(watched.map((c) => titleKey(c.id)).filter((k): k is string => !!k)),
    [watched],
  );

  const collections = useMemo<CuratedCollection[]>(() => {
    if (!query.data) return [];
    const followed = new Set(query.data.follows.map((f) => f.drawer_id));
    return query.data.drawers.map((d) => {
      const items: CollectionItem[] = query.data.items
        .filter((i) => i.drawer_id === d.id)
        .map((i) => ({
          key: `${i.media_type}-${i.tmdb_id}`,
          mediaType: i.media_type === "tv" ? "tv" : "movie",
          tmdbId: i.tmdb_id,
          title: i.title,
          posterUrl: i.poster_url,
          position: i.position,
        }));
      return {
        id: d.id,
        slug: d.slug,
        name: d.name,
        description: d.description,
        items,
        isFollowing: followed.has(d.id),
        watchedCount: collectionProgress(items, watchedKeys),
      };
    });
  }, [query.data, watchedKeys]);

  return { ...query, collections, watchedKeys };
}

export function useFollowCollection() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ drawerId, follow }: { drawerId: string; follow: boolean }) => {
      if (!user) throw new Error("Entre na sua conta para seguir coleções.");
      const { error } = follow
        ? await supabase.from("curated_drawer_follows").insert({ user_id: user.id, drawer_id: drawerId })
        : await supabase.from("curated_drawer_follows").delete().eq("drawer_id", drawerId).eq("user_id", user.id);
      if (error && error.code !== "23505") throw error;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: [COLLECTIONS_KEY] }),
  });
}

/**
 * Pôsteres que faltam em itens de coleção são buscados no TMDB uma vez e
 * guardados em cache. Devolve um mapa chave -> URL.
 */
export function useCollectionPosters(items: CollectionItem[], enabled = true): Record<string, string> {
  const missing = items.filter((i) => !i.posterUrl);
  const results = useQueries({
    queries: missing.map((item) => ({
      queryKey: ["collection-poster", item.key],
      enabled,
      staleTime: Infinity,
      gcTime: 24 * 60 * 60_000,
      retry: 1,
      queryFn: async () => {
        const details = item.mediaType === "tv" ? await getTVDetails(item.tmdbId) : await getMovieDetails(item.tmdbId);
        return details.poster_path ? getTMDBImageUrl(details.poster_path) : null;
      },
    })),
  });
  const map: Record<string, string> = {};
  for (const item of items) {
    if (item.posterUrl) map[item.key] = item.posterUrl;
  }
  missing.forEach((item, index) => {
    const url = results[index]?.data;
    if (url) map[item.key] = url;
  });
  return map;
}
