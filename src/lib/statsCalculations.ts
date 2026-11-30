import {
  getEffectiveSeriesRating,
  makeKey,
  type RatingsMap,
} from "@/lib/ratingInheritance";

export const DEFAULT_MOVIE_RUNTIME_MIN = 110;
export const DEFAULT_EPISODE_RUNTIME_MIN = 45;

export const MONTH_NAMES_PT = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
] as const;

export const MONTH_SHORT_PT = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
] as const;

export interface UserStatsSummary {
  titles_watched: number;
  movies_watched: number;
  series_watched: number;
  episodes_watched: number;
  total_hours: number;
}

export interface RatingDistributionItem {
  rating: number;
  count: number;
}

export interface TopGenreItem {
  genre: string;
  count: number;
}

export interface MonthlyActivityItem {
  month: number;
  titles: number;
  episodes: number;
  count: number;
}

export interface MostActiveMonth {
  year: number;
  month: number;
  count: number;
  titles: number;
  episodes: number;
}

export interface TopTitleItem {
  production_id: string;
  production_type: "movie" | "tv";
  title: string;
  poster_url: string | null;
  rating: number;
  is_inherited: boolean;
}

export interface BrazilianPct {
  count: number;
  total: number;
  percentage: number;
}

export interface MostBingedSeries {
  tmdb_tv_id: number;
  production_id: string;
  title: string;
  poster_url: string | null;
  episodes_watched: number;
  estimated_hours: number;
}

export interface UserStatsResponse {
  is_premium: boolean;
  year: number | null;
  available_years: number[];
  summary: UserStatsSummary;
  rating_distribution?: RatingDistributionItem[];
  top_genres?: TopGenreItem[];
  monthly_activity?: MonthlyActivityItem[];
  most_active_month?: MostActiveMonth | null;
  top_titles?: TopTitleItem[];
  brazilian_pct?: BrazilianPct;
  most_binged_series?: MostBingedSeries | null;
}

export interface WatchedMovieInput {
  runtime?: number | null;
  rewatchCount?: number | null;
}

export interface WatchedEpisodeInput {
  tmdbTvId: number;
  episodeRuntime?: number | null;
}

export interface WatchedSeriesFallbackInput {
  tmdbTvId?: number | null;
  numberOfEpisodes?: number | null;
  episodeRuntime?: number | null;
  rewatchCount?: number | null;
}

/**
 * Espelha o cálculo de horas totais da RPC `get_user_stats`:
 * - Filmes: runtime em minutos (fallback 110) * (1 + rewatchCount)
 * - Episódios registrados: episodeRuntime (fallback 45) por episódio
 * - Séries em "Assistidos" sem episódios individuais registrados no período:
 *   numberOfEpisodes * episodeRuntime * (1 + rewatchCount)
 */
export function calculateTotalWatchHours(input: {
  movies: WatchedMovieInput[];
  episodes: WatchedEpisodeInput[];
  watchedSeries?: WatchedSeriesFallbackInput[];
}): number {
  const movieMinutes = input.movies.reduce((sum, movie) => {
    const runtime =
      typeof movie.runtime === "number" && movie.runtime > 0
        ? movie.runtime
        : DEFAULT_MOVIE_RUNTIME_MIN;
    const watches = 1 + Math.max(movie.rewatchCount ?? 0, 0);
    return sum + runtime * watches;
  }, 0);

  const seriesWithEpisodes = new Set<number>();
  const episodeMinutes = input.episodes.reduce((sum, ep) => {
    seriesWithEpisodes.add(ep.tmdbTvId);
    const runtime =
      typeof ep.episodeRuntime === "number" && ep.episodeRuntime > 0
        ? ep.episodeRuntime
        : DEFAULT_EPISODE_RUNTIME_MIN;
    return sum + runtime;
  }, 0);

  const extraSeriesMinutes = (input.watchedSeries ?? []).reduce((sum, series) => {
    if (series.tmdbTvId != null && seriesWithEpisodes.has(series.tmdbTvId)) {
      return sum;
    }
    if (!series.numberOfEpisodes || series.numberOfEpisodes <= 0) {
      return sum;
    }
    const runtime =
      typeof series.episodeRuntime === "number" && series.episodeRuntime > 0
        ? series.episodeRuntime
        : DEFAULT_EPISODE_RUNTIME_MIN;
    const watches = 1 + Math.max(series.rewatchCount ?? 0, 0);
    return sum + series.numberOfEpisodes * runtime * watches;
  }, 0);

  return Math.round(((movieMinutes + episodeMinutes + extraSeriesMinutes) / 60) * 10) / 10;
}

export interface EpisodeRatingRow {
  season_number: number | null;
  episode_number: number | null;
  rating: number;
}

export interface StatsEffectiveRating {
  rating: number | null;
  isInherited: boolean;
}

/**
 * Espelha a herança de notas usada na RPC `get_user_stats`:
 * 1. Nota explícita na gaveta (user_drawer_assignments.rating) sempre vence.
 * 2. Para séries sem nota na gaveta, usa a hierarquia de `episode_ratings`:
 *    nota explícita da série -> média das notas efetivas das temporadas
 *    (onde nota explícita da temporada vence média de episódios).
 */
export function resolveStatsEffectiveRating(input: {
  productionType: "movie" | "tv";
  assignmentRating: number | null | undefined;
  episodeRatings?: EpisodeRatingRow[];
}): StatsEffectiveRating {
  if (typeof input.assignmentRating === "number" && input.assignmentRating > 0) {
    return { rating: input.assignmentRating, isInherited: false };
  }

  if (input.productionType !== "tv" || !input.episodeRatings?.length) {
    return { rating: null, isInherited: false };
  }

  const map: RatingsMap = new Map();
  const seasons = new Set<number>();

  for (const row of input.episodeRatings) {
    map.set(makeKey(row.season_number, row.episode_number), row.rating);
    if (row.season_number != null) {
      seasons.add(row.season_number);
    }
  }

  const effective = getEffectiveSeriesRating(map, Array.from(seasons));
  if (effective.value == null) {
    return { rating: null, isInherited: false };
  }

  return {
    rating: effective.value,
    isInherited: effective.isAverage,
  };
}

export function buildRatingDistribution(ratings: Array<number | null>): RatingDistributionItem[] {
  const counts = new Map<number, number>();
  for (let i = 1; i <= 10; i++) counts.set(i, 0);

  for (const value of ratings) {
    if (value == null || Number.isNaN(value)) continue;
    const bucket = Math.min(10, Math.max(1, Math.round(value)));
    counts.set(bucket, (counts.get(bucket) ?? 0) + 1);
  }

  return Array.from({ length: 10 }, (_, idx) => ({
    rating: idx + 1,
    count: counts.get(idx + 1) ?? 0,
  }));
}

export function formatMonthLabel(month: number, year?: number): string {
  const name = MONTH_NAMES_PT[month - 1] ?? `Mês ${month}`;
  return year ? `${name} de ${year}` : name;
}