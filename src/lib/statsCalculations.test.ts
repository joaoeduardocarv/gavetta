import { describe, expect, it } from "vitest";
import {
  buildRatingDistribution,
  calculateTotalWatchHours,
  DEFAULT_EPISODE_RUNTIME_MIN,
  DEFAULT_MOVIE_RUNTIME_MIN,
  resolveStatsEffectiveRating,
} from "@/lib/statsCalculations";

describe("calculateTotalWatchHours", () => {
  it("calcula horas de filmes com runtime real e fallback de 110 min quando ausente", () => {
    const hours = calculateTotalWatchHours({
      movies: [{ runtime: 120 }, { runtime: null }, { runtime: 0 }],
      episodes: [],
    });
    const expected = Math.round(((120 + DEFAULT_MOVIE_RUNTIME_MIN * 2) / 60) * 10) / 10;
    expect(hours).toBe(expected);
  });

  it("considera rewatch_count na duração total dos filmes", () => {
    const hours = calculateTotalWatchHours({
      movies: [{ runtime: 90, rewatchCount: 2 }], // 3 visualizações = 270 min = 4.5h
      episodes: [],
    });
    expect(hours).toBe(4.5);
  });

  it("soma episódios usando runtime da série e fallback de 45 min", () => {
    const hours = calculateTotalWatchHours({
      movies: [],
      episodes: [
        { tmdbTvId: 10, episodeRuntime: 60 },
        { tmdbTvId: 10, episodeRuntime: 60 },
        { tmdbTvId: 20, episodeRuntime: null },
      ],
    });
    const expected = Math.round(((120 + DEFAULT_EPISODE_RUNTIME_MIN) / 60) * 10) / 10;
    expect(hours).toBe(expected);
  });

  it("usa number_of_episodes apenas para séries sem episódios individuais marcados", () => {
    const hours = calculateTotalWatchHours({
      movies: [],
      episodes: [
        { tmdbTvId: 10, episodeRuntime: 30 },
        { tmdbTvId: 10, episodeRuntime: 30 },
      ],
      watchedSeries: [
        // Já tem episódios individuais marcados -> não deve contar duas vezes
        { tmdbTvId: 10, numberOfEpisodes: 8, episodeRuntime: 30 },
        // Não tem episódios marcados -> conta 4 * 45 = 180 min
        { tmdbTvId: 99, numberOfEpisodes: 4, episodeRuntime: null },
      ],
    });
    // 60 + 180 = 240 min = 4h
    expect(hours).toBe(4);
  });
});

describe("resolveStatsEffectiveRating (herança de notas)", () => {
  it("usa a nota explícita da gaveta com prioridade máxima", () => {
    const result = resolveStatsEffectiveRating({
      productionType: "tv",
      assignmentRating: 9,
      episodeRatings: [
        { season_number: null, episode_number: null, rating: 6 },
        { season_number: 1, episode_number: 1, rating: 5 },
      ],
    });
    expect(result).toEqual({ rating: 9, isInherited: false });
  });

  it("usa nota explícita da série em episode_ratings quando não há nota na gaveta", () => {
    const result = resolveStatsEffectiveRating({
      productionType: "tv",
      assignmentRating: null,
      episodeRatings: [
        { season_number: null, episode_number: null, rating: 8 },
        { season_number: 1, episode_number: 1, rating: 4 },
      ],
    });
    expect(result).toEqual({ rating: 8, isInherited: false });
  });

  it("herda a média das notas efetivas das temporadas quando só episódios/temporadas foram avaliados", () => {
    const result = resolveStatsEffectiveRating({
      productionType: "tv",
      assignmentRating: null,
      episodeRatings: [
        // Temporada 1: média dos episódios (8 e 10) = 9
        { season_number: 1, episode_number: 1, rating: 8 },
        { season_number: 1, episode_number: 2, rating: 10 },
        // Temporada 2: nota explícita da temporada = 7 (vence episódio 4)
        { season_number: 2, episode_number: null, rating: 7 },
        { season_number: 2, episode_number: 1, rating: 4 },
      ],
    });
    // Média de 9 e 7 = 8
    expect(result).toEqual({ rating: 8, isInherited: true });
  });

  it("arredonda notas herdadas na distribuição de 1 a 10", () => {
    const dist = buildRatingDistribution([8.6, 8.4, 10, null]);
    expect(dist.find((d) => d.rating === 9)?.count).toBe(1);
    expect(dist.find((d) => d.rating === 8)?.count).toBe(1);
    expect(dist.find((d) => d.rating === 10)?.count).toBe(1);
  });
});