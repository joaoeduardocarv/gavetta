import { useEffect, useState, useCallback, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import { airedEpisodeTotal, hasNewEpisodesSince } from "@/lib/episodeProgress";

function saveFailed() {
  toast({ variant: "destructive", title: "Não foi possível salvar", description: "Confira sua conexão e tente de novo." });
}

const WATCHED_EPISODES_EVENT = "watched-episodes-changed";

/** Notifies other components (mini cards, badges) that episode data changed. */
function emitWatchedEpisodesChange(tmdbTvId: number | null) {
  if (typeof window === "undefined" || tmdbTvId == null) return;
  window.dispatchEvent(
    new CustomEvent(WATCHED_EPISODES_EVENT, { detail: { tmdbTvId } })
  );
}

interface WatchedEpisodeRow {
  season_number: number;
  episode_number: number;
}

/**
 * Manages watched-episode state for a single TV series (by TMDB id).
 * Returns helpers to check, toggle individual episodes, and mark/unmark whole seasons.
 */
export function useWatchedEpisodes(tmdbTvId: number | null) {
  const { user } = useAuth();
  const [watched, setWatched] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(false);
  const fetchKey = useRef<string | null>(null);

  const makeKey = (s: number, e: number) => `${s}:${e}`;

  const refetch = useCallback(async () => {
    if (!user || tmdbTvId == null) {
      setWatched(new Set());
      return;
    }
    setIsLoading(true);
    try {
      const { data, error } = await supabase
        .from("watched_episodes")
        .select("season_number, episode_number")
        .eq("user_id", user.id)
        .eq("tmdb_tv_id", tmdbTvId);
      if (error) throw error;
      const next = new Set<string>();
      (data as WatchedEpisodeRow[] | null)?.forEach((r) =>
        next.add(makeKey(r.season_number, r.episode_number))
      );
      setWatched(next);
    } catch (err) {
      console.error("Error fetching watched episodes:", err);
    } finally {
      setIsLoading(false);
    }
  }, [user, tmdbTvId]);

  useEffect(() => {
    const key = `${user?.id ?? ""}:${tmdbTvId ?? ""}`;
    if (fetchKey.current === key) return;
    fetchKey.current = key;
    refetch();
  }, [user?.id, tmdbTvId, refetch]);

  const isWatched = useCallback(
    (season: number, episode: number) => watched.has(makeKey(season, episode)),
    [watched]
  );

  const watchedCountForSeason = useCallback(
    (season: number) => {
      let count = 0;
      watched.forEach((k) => {
        if (k.startsWith(`${season}:`)) count++;
      });
      return count;
    },
    [watched]
  );

  const totalWatched = watched.size;

  const toggleEpisode = useCallback(
    async (season: number, episode: number) => {
      if (!user || tmdbTvId == null) return;
      const key = makeKey(season, episode);
      const wasWatched = watched.has(key);

      // Optimistic update
      setWatched((prev) => {
        const next = new Set(prev);
        if (wasWatched) next.delete(key);
        else next.add(key);
        return next;
      });
      emitWatchedEpisodesChange(tmdbTvId);

      try {
        if (wasWatched) {
          const { error } = await supabase
            .from("watched_episodes")
            .delete()
            .eq("user_id", user.id)
            .eq("tmdb_tv_id", tmdbTvId)
            .eq("season_number", season)
            .eq("episode_number", episode);
          if (error) throw error;
          emitWatchedEpisodesChange(tmdbTvId);
        } else {
          const { error } = await supabase.from("watched_episodes").insert({
            user_id: user.id,
            tmdb_tv_id: tmdbTvId,
            season_number: season,
            episode_number: episode,
          });
          if (error) throw error;
          emitWatchedEpisodesChange(tmdbTvId);
        }
      } catch (err) {
        console.error("Error toggling episode:", err);
        saveFailed();
        // Revert
        setWatched((prev) => {
          const next = new Set(prev);
          if (wasWatched) next.add(key);
          else next.delete(key);
          return next;
        });
      }
    },
    [user, tmdbTvId, watched]
  );

  const markSeason = useCallback(
    async (season: number, episodeNumbers: number[]) => {
      if (!user || tmdbTvId == null) return;
      const toAdd = episodeNumbers.filter(
        (ep) => !watched.has(makeKey(season, ep))
      );
      if (toAdd.length === 0) return;

      // Optimistic
      setWatched((prev) => {
        const next = new Set(prev);
        toAdd.forEach((ep) => next.add(makeKey(season, ep)));
        return next;
      });
      emitWatchedEpisodesChange(tmdbTvId);

      try {
        const rows = toAdd.map((ep) => ({
          user_id: user.id,
          tmdb_tv_id: tmdbTvId,
          season_number: season,
          episode_number: ep,
        }));
        // Ignora episódios já gravados (outro aparelho ou toque duplo) em vez de falhar tudo.
        const { error } = await supabase
          .from("watched_episodes")
          .upsert(rows, { onConflict: "user_id,tmdb_tv_id,season_number,episode_number", ignoreDuplicates: true });
        if (error) throw error;
        emitWatchedEpisodesChange(tmdbTvId);
      } catch (err) {
        console.error("Error marking season:", err);
        saveFailed();
        await refetch();
      }
    },
    [user, tmdbTvId, watched, refetch]
  );

  const unmarkSeason = useCallback(
    async (season: number) => {
      if (!user || tmdbTvId == null) return;
      const previous = new Set(watched);

      // Optimistic
      setWatched((prev) => {
        const next = new Set(prev);
        next.forEach((k) => {
          if (k.startsWith(`${season}:`)) next.delete(k);
        });
        return next;
      });
      emitWatchedEpisodesChange(tmdbTvId);

      try {
        const { error } = await supabase
          .from("watched_episodes")
          .delete()
          .eq("user_id", user.id)
          .eq("tmdb_tv_id", tmdbTvId)
          .eq("season_number", season);
        if (error) throw error;
        emitWatchedEpisodesChange(tmdbTvId);
      } catch (err) {
        console.error("Error unmarking season:", err);
        saveFailed();
        setWatched(previous);
      }
    },
      [user, tmdbTvId, watched]
  );

  /**
   * Marks every episode of the entire series as watched, given the list of seasons
   * with their episode counts. Skips already-watched episodes. Excludes season 0 (specials).
   */
  const markAllSeasons = useCallback(
    async (seasonsInfo: { season_number: number; episode_count: number }[]) => {
      if (!user || tmdbTvId == null) return;
      const toAdd: { season: number; episode: number }[] = [];
      seasonsInfo.forEach(({ season_number, episode_count }) => {
        if (season_number <= 0 || !episode_count) return;
        for (let ep = 1; ep <= episode_count; ep++) {
          if (!watched.has(makeKey(season_number, ep))) {
            toAdd.push({ season: season_number, episode: ep });
          }
        }
      });
      if (toAdd.length === 0) return;

      // Optimistic
      setWatched((prev) => {
        const next = new Set(prev);
        toAdd.forEach(({ season, episode }) => next.add(makeKey(season, episode)));
        return next;
      });
      emitWatchedEpisodesChange(tmdbTvId);

      try {
        const rows = toAdd.map(({ season, episode }) => ({
          user_id: user.id,
          tmdb_tv_id: tmdbTvId,
          season_number: season,
          episode_number: episode,
        }));
        const { error } = await supabase
          .from("watched_episodes")
          .upsert(rows, { onConflict: "user_id,tmdb_tv_id,season_number,episode_number", ignoreDuplicates: true });
        if (error) throw error;
        emitWatchedEpisodesChange(tmdbTvId);
      } catch (err) {
        console.error("Error marking all seasons:", err);
        saveFailed();
        await refetch();
      }
    },
    [user, tmdbTvId, watched, refetch]
  );

  return {
    isLoading,
    isWatched,
    toggleEpisode,
    markSeason,
    markAllSeasons,
    unmarkSeason,
    watchedCountForSeason,
    totalWatched,
    refetch,
  };
}

/**
 * Lightweight version: just counts total watched episodes for a TV id.
 * Used by ContentCard to show progress badge.
 */
export function useWatchedEpisodeCount(tmdbTvId: number | null) {
  const { user } = useAuth();
  const [count, setCount] = useState<number>(0);

  const fetchCount = useCallback(async () => {
    if (!user || tmdbTvId == null) {
      setCount(0);
      return;
    }
    const { count: c } = await supabase
      .from("watched_episodes")
      .select("episode_number", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("tmdb_tv_id", tmdbTvId);
    setCount(c ?? 0);
  }, [user?.id, tmdbTvId]);

  useEffect(() => {
    fetchCount();
  }, [fetchCount]);

  // Keeps the mini-card badge in sync when episodes are toggled elsewhere
  useEffect(() => {
    if (tmdbTvId == null) return;
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ tmdbTvId: number }>).detail;
      if (detail?.tmdbTvId === tmdbTvId) fetchCount();
    };
    window.addEventListener(WATCHED_EPISODES_EVENT, handler);
    return () => window.removeEventListener(WATCHED_EPISODES_EVENT, handler);
  }, [tmdbTvId, fetchCount]);

  return count;
}

/**
 * Returns watched count and the number of episodes already released (TMDB id).
 * The TMDB lookup only happens when something was watched (the badge is hidden
 * otherwise), so long drawers don't fire one request per series card.
 */
export function useSeriesEpisodeProgress(tmdbTvId: number | null, watchedSince: string | null = null) {
  const watched = useWatchedEpisodeCount(tmdbTvId);
  const hasWatched = watched > 0;
  const [details, setDetails] = useState<import("@/lib/tmdb").TMDBTVDetails | null>(null);

  // Só busca no TMDB quando há algo a mostrar: episódio assistido (progresso) ou
  // série em Assistidos (selo "Novos episódios"). O TMDB é cacheado no servidor.
  const needsDetails = tmdbTvId != null && (hasWatched || !!watchedSince);
  useEffect(() => {
    let cancelled = false;
    if (!needsDetails || tmdbTvId == null) {
      setDetails(null);
      return;
    }
    import("@/lib/tmdb").then(({ getTVDetails }) => {
      getTVDetails(tmdbTvId)
        .then((d) => {
          if (!cancelled) setDetails(d ?? null);
        })
        .catch(() => {
          if (!cancelled) setDetails(null);
        });
    });
    return () => {
      cancelled = true;
    };
  }, [tmdbTvId, needsDetails]);

  const total = details && hasWatched ? airedEpisodeTotal(details) : 0;
  const hasNewEpisodes = !!details && hasNewEpisodesSince(details, watchedSince, watched);
  return { watched, total, hasNewEpisodes };
}
