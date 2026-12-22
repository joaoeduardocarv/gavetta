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
export function airedEpisodeTotal(
  details: Pick<TMDBTVDetails, "number_of_episodes" | "seasons" | "last_episode_to_air" | "next_episode_to_air">,
  today = localToday(),
): number {
  const seasons = (details.seasons ?? []).filter((s) => s.season_number > 0);
  const fallback = details.number_of_episodes || seasons.reduce((sum, s) => sum + (s.episode_count ?? 0), 0);
  const candidates = [details.last_episode_to_air, details.next_episode_to_air].filter((r) => aired(r, today)) as TMDBEpisodeRef[];
  if (candidates.length === 0) {
    // Sem referência: só confia no total quando nenhum episódio é futuro.
    return details.last_episode_to_air === undefined ? fallback : details.next_episode_to_air ? 0 : fallback;
  }
  const latest = candidates.reduce((a, b) =>
    b.season_number > a.season_number || (b.season_number === a.season_number && b.episode_number > a.episode_number) ? b : a,
  );
  const before = seasons
    .filter((s) => s.season_number < latest.season_number)
    .reduce((sum, s) => sum + (s.episode_count ?? 0), 0);
  return Math.min(fallback || Infinity, before + latest.episode_number);
}
