import { describe, expect, it } from "vitest";
import { airedEpisodeTotal, hasNewEpisodesSince } from "./episodeProgress";

const seasons = [
  { id: 0, season_number: 0, episode_count: 3, air_date: "", poster_path: null, name: "Especiais", overview: "" },
  { id: 1, season_number: 1, episode_count: 10, air_date: "2024-01-01", poster_path: null, name: "T1", overview: "" },
  { id: 2, season_number: 2, episode_count: 8, air_date: "2026-11-24", poster_path: null, name: "T2", overview: "" },
];

describe("episódios lançados", () => {
  it("série em andamento conta só até o último episódio lançado", () => {
    // Como Dexter: Ressurreição em 22/12/2026 (T2 com 8 anunciados, E05 lançado).
    expect(airedEpisodeTotal({
      number_of_episodes: 18, seasons,
      last_episode_to_air: { season_number: 2, episode_number: 5, air_date: "2026-12-15" },
      next_episode_to_air: { season_number: 2, episode_number: 6, air_date: "2026-12-29" },
    }, "2026-12-22")).toBe(15);
  });

  it("usa o próximo episódio quando a data dele já chegou e o TMDB não atualizou", () => {
    expect(airedEpisodeTotal({
      number_of_episodes: 18, seasons,
      last_episode_to_air: { season_number: 2, episode_number: 5, air_date: "2026-12-15" },
      next_episode_to_air: { season_number: 2, episode_number: 6, air_date: "2026-12-22" },
    }, "2026-12-22")).toBe(16);
  });

  it("série encerrada usa o total do TMDB", () => {
    expect(airedEpisodeTotal({
      number_of_episodes: 18, seasons,
      last_episode_to_air: { season_number: 2, episode_number: 8, air_date: "2026-01-10" },
      next_episode_to_air: null,
    }, "2026-12-22")).toBe(18);
  });

  it("série que ainda não estreou tem 0 lançados", () => {
    expect(airedEpisodeTotal({
      number_of_episodes: 8, seasons: [seasons[2]],
      last_episode_to_air: null,
      next_episode_to_air: { season_number: 1, episode_number: 1, air_date: "2027-03-01" },
    }, "2026-12-22")).toBe(0);
  });

  it("sem dados de último episódio, mantém o comportamento antigo", () => {
    expect(airedEpisodeTotal({ number_of_episodes: 18, seasons }, "2026-12-22")).toBe(18);
  });
});

describe("selo Novos episódios", () => {
  const details = {
    number_of_episodes: 18, seasons,
    last_episode_to_air: { season_number: 2, episode_number: 5, air_date: "2026-12-15" },
    next_episode_to_air: { season_number: 2, episode_number: 6, air_date: "2026-12-29" },
  };

  it("aparece quando saiu episódio depois que a série foi para Assistidos", () => {
    expect(hasNewEpisodesSince(details, "2026-06-01T12:00:00Z", 0, "2026-12-22")).toBe(true);
  });

  it("não aparece se o último episódio é de antes ou do mesmo dia", () => {
    expect(hasNewEpisodesSince(details, "2026-12-15T22:00:00-03:00", 0, "2026-12-22")).toBe(false);
    expect(hasNewEpisodesSince(details, "2026-12-20T12:00:00Z", 0, "2026-12-22")).toBe(false);
  });

  it("não aparece para quem marca episódios e está em dia", () => {
    expect(hasNewEpisodesSince(details, "2026-06-01T12:00:00Z", 15, "2026-12-22")).toBe(false);
    expect(hasNewEpisodesSince(details, "2026-06-01T12:00:00Z", 14, "2026-12-22")).toBe(true);
  });

  it("não aparece fora de Assistidos nem sem dados do TMDB", () => {
    expect(hasNewEpisodesSince(details, null, 0, "2026-12-22")).toBe(false);
    expect(hasNewEpisodesSince({ number_of_episodes: 18, seasons }, "2026-06-01T12:00:00Z", 0, "2026-12-22")).toBe(false);
  });
});
