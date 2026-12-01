import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { getBRStreamingProviders, getMovieWatchProviders, getTVWatchProviders } from "@/lib/tmdb";
import { extractTmdbInfoFromId } from "@/lib/contentNormalizer";
import { isInMyStreamings } from "@/lib/streamingServices";
import type { Content } from "@/lib/mockData";

export function useStreamingServices() {
  const { user } = useAuth();
  const client = useQueryClient();
  const key = ["my-streaming-services", user?.id];
  const query = useQuery({
    queryKey: key, enabled: !!user, staleTime: 60_000,
    queryFn: async () => {
      if (!user) return [];
      const { data, error } = await supabase.from("user_streaming_services").select("provider_id,provider_name").eq("user_id", user.id).order("provider_id");
      if (error) throw error;
      return data;
    },
  });
  const toggle = useMutation({
    mutationFn: async ({ id, name, selected }: { id: number; name: string; selected: boolean }) => {
      if (!user) throw new Error("Entre na sua conta para salvar.");
      const result = selected
        ? await supabase.from("user_streaming_services").delete().eq("user_id", user.id).eq("provider_id", id)
        : await supabase.from("user_streaming_services").insert({ user_id: user.id, provider_id: id, provider_name: name });
      if (result.error) throw result.error;
    },
    onSuccess: () => client.invalidateQueries({ queryKey: key }),
  });
  return { services: query.data || [], ids: (query.data || []).map(s => s.provider_id), isLoading: query.isLoading, error: query.error, toggle };
}

export function useStreamingCatalogue(enabled: boolean) {
  return useQuery({ queryKey: ["br-streaming-catalogue"], queryFn: getBRStreamingProviders, enabled, staleTime: 24 * 60 * 60_000 });
}

export function useMyStreamingFilter(contents: Content[], active: boolean) {
  const { ids, isLoading: servicesLoading } = useStreamingServices();
  const contentIds = contents.map(c => c.id).sort();
  const query = useQuery({
    queryKey: ["my-streaming-matches", ids, contentIds], enabled: active && !servicesLoading,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const matches: string[] = [];
      if (!ids.length) return matches;
      for (let i = 0; i < contentIds.length; i += 5) {
        await Promise.all(contentIds.slice(i, i + 5).map(async id => {
          const parsed = extractTmdbInfoFromId(id);
          if (!parsed) return;
          const providers = parsed.mediaType === "movie" ? await getMovieWatchProviders(parsed.tmdbId) : await getTVWatchProviders(parsed.tmdbId);
          if (isInMyStreamings(providers, ids)) matches.push(id);
        }));
      }
      return matches;
    },
  });
  return { matches: new Set(query.data || []), isLoading: active && (servicesLoading || query.isLoading), error: active ? query.error : null, hasServices: ids.length > 0 };
}