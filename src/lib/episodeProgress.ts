import type { TMDBEpisodeRef, TMDBTVDetails } from "@/lib/tmdb";

/** Data de hoje (aaaa-mm-dd) no fuso do aparelho, como o resto da tela de episódios. */
export function localToday(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function aired(ref: TMDBEpisodeRef | null | undefined, today: string): ref is TMDBEpisodeRef {
  return !!ref && ref.season_number > 0 && !!ref.air_date && ref.air_date <= today;
}

/**
 * Quantos episódios da série (sem especiais) já foram lançados.
 *
 * `number_of_episodes` do TMDB inclui episódios só anunciados, então uma série em
 * andamento nunca chegava a "completa", mesmo com tudo o que saiu já assistido.
 * Conta as temporadas anteriores inteiras e a atual até o último episódio lançado.
 * O próximo episódio também conta quando a data dele já chegou, porque o TMDB
 * demora alguns dias para atualizar o último.
 */
/** O episódio mais recente já lançado (último ou próximo, se a data já chegou). */
export function latestAiredEpisode(
  details: Pick<TMDBTVDetails, "last_episode_to_air" | "next_episode_to_air">,
  today = localToday(),
): TMDBEpisodeRef | null {
  const candidates = [details.last_episode_to_air, details.next_episode_to_air].filter((r) => aired(r, today)) as TMDBEpisodeRef[];
  if (candidates.length === 0) return null;
  return candidates.reduce((a, b) =>
    b.season_number > a.season_number || (b.season_number === a.season_number && b.episode_number > a.episode_number) ? b : a,
  );
}

/**
 * Selo "Novos episódios" para série em Assistidos: saiu episódio depois do dia em
 * que a série entrou em Assistidos. Quem marca episódios e já está em dia não vê
 * o selo. A série nunca muda de gaveta sozinha (decisão do produto, 22/12/2026).
 */
export function hasNewEpisodesSince(
  details: Pick<TMDBTVDetails, "number_of_episodes" | "seasons" | "last_episode_to_air" | "next_episode_to_air">,
  watchedSince: string | null | undefined,
  watchedEpisodes: number,
  today = localToday(),
): boolean {
  if (!watchedSince) return false;
  const latest = latestAiredEpisode(details, today);
  if (!latest?.air_date) return false;
  const sinceDay = localToday(new Date(watchedSince));
  if (latest.air_date <= sinceDay) return false;
  if (watchedEpisodes > 0 && watchedEpisodes >= airedEpisodeTotal(details, today)) return false;
  return true;
}

export function airedEpisodeTotal(
  details: Pick<TMDBTVDetails, "number_of_episodes" | "seasons" | "last_episode_to_air" | "next_episode_to_air">,
  today = localToday(),
): number {
  const seasons = (details.seasons ?? []).filter((s) => s.season_number > 0);
  const fallback = details.number_of_episodes || seasons.reduce((sum, s) => sum + (s.episode_count ?? 0), 0);
  const latest = latestAiredEpisode(details, today);
  if (!latest) {
    // Sem referência: só confia no total quando nenhum episódio é futuro.
    return details.last_episode_to_air === undefined ? fallback : details.next_episode_to_air ? 0 : fallback;
  }
  const before = seasons
    .filter((s) => s.season_number < latest.season_number)
    .reduce((sum, s) => sum + (s.episode_count ?? 0), 0);
  return Math.min(fallback || Infinity, before + latest.episode_number);
}
