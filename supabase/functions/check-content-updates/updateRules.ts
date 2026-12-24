// Regras puras dos avisos de catálogo (sem Supabase nem TMDB), testadas em
// src/lib/contentUpdateRules.test.ts. Revisadas no Dia 2 do plano (22/12/2026).
import { daysUntil } from './dateHelpers.ts';

/** Quantos dias para trás um episódio/temporada ainda conta como "acabou de sair". */
export const AIRED_WINDOW_DAYS = 2;
/** Intervalo mínimo entre dois avisos de disponibilidade do mesmo serviço para o mesmo título. */
export const AVAILABILITY_COOLDOWN_DAYS = 14;

export interface ProviderEntry { provider_id: number; provider_name: string }
export interface WatchProviders { flatrate?: ProviderEntry[]; rent?: ProviderEntry[]; buy?: ProviderEntry[] }

// O TMDB/JustWatch lista o mesmo serviço em várias variações (plano com anúncios,
// canais da Amazon/Apple, planos premium). Para o usuário, é um serviço só.
const BRANDS: Array<[RegExp, string]> = [
  [/^paramount/i, 'Paramount+'],
  [/^netflix/i, 'Netflix'],
  [/^(amazon )?prime video/i, 'Prime Video'],
  [/^(hbo )?max\b|^hbo max/i, 'Max'],
  [/^disney/i, 'Disney+'],
  [/^globoplay/i, 'Globoplay'],
  [/^apple tv/i, 'Apple TV+'],
  [/^mubi/i, 'Mubi'],
  [/^crunchyroll/i, 'Crunchyroll'],
  [/^claro tv/i, 'Claro tv+'],
];
const VARIANT_SUFFIX = /\s+(standard with ads|with ads|basic with ads|amazon channel|apple tv channel|roku premium channel|premium)$/i;

export function serviceBrand(name: string): string {
  const clean = name.trim();
  for (const [pattern, brand] of BRANDS) if (pattern.test(clean)) return brand;
  let base = clean;
  while (VARIANT_SUFFIX.test(base)) base = base.replace(VARIANT_SUFFIX, '').trim();
  return base || clean;
}

export function subscriptionBrands(providers: WatchProviders | null | undefined): string[] {
  return [...new Set((providers?.flatrate || []).map((p) => serviceBrand(p.provider_name)))].sort();
}

export function brandChanges(oldP: WatchProviders | null | undefined, newP: WatchProviders | null | undefined) {
  const before = subscriptionBrands(oldP);
  const after = subscriptionBrands(newP);
  return { added: after.filter((b) => !before.includes(b)), removed: before.filter((b) => !after.includes(b)) };
}

/**
 * Corta avisos de disponibilidade que "piscam": se o mesmo serviço (ou aluguel/compra)
 * já gerou aviso para este título nos últimos dias, não avisa de novo.
 */
export function withinCooldown(lastAlertDay: string | undefined, today: string, days = AVAILABILITY_COOLDOWN_DAYS): boolean {
  if (!lastAlertDay) return false;
  const diff = (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${lastAlertDay}T00:00:00Z`)) / 86_400_000;
  return Number.isFinite(diff) && diff >= 0 && diff < days;
}

/** Decide com o histórico anterior; o chamador só grava o alerta de hoje depois desta leitura. */
export function shouldSendArrivalAlert(
  arrived: boolean,
  firstCheck: boolean,
  lastAlertDay: string | undefined,
  today: string,
): boolean {
  return arrived && !firstCheck && !withinCooldown(lastAlertDay, today);
}

/** true quando o título nunca foi verificado: a primeira leitura só registra o estado. */
export function isFirstCheck(snapshot: Record<string, unknown> | null | undefined): boolean {
  return !snapshot || typeof snapshot._last_update_check !== 'string';
}

export interface SeasonRef { season_number?: unknown; air_date?: unknown }
export interface EpisodeRef { season_number?: unknown; episode_number?: unknown; air_date?: unknown; name?: unknown }
export interface AiredEpisode { season: number; episode: number; air_date: string; name: string; daysAgo: number }

function recentlyAired(air: unknown, now: number): number | null {
  if (typeof air !== 'string') return null;
  const d = daysUntil(air, now);
  return Number.isFinite(d) && d <= 0 && d >= -AIRED_WINDOW_DAYS ? Math.abs(d) : null;
}

/** Temporada que estreou hoje ou nos últimos dias e ainda não foi avisada. */
export function seasonToAnnounce(seasons: SeasonRef[], notifiedSeason: number | undefined, now = Date.now()) {
  let best: { season: number; air_date: string; daysAgo: number } | null = null;
  for (const s of seasons) {
    const n = Number(s.season_number);
    const daysAgo = recentlyAired(s.air_date, now);
    if (!Number.isInteger(n) || n <= 0 || daysAgo === null) continue;
    if (!best || n > best.season) best = { season: n, air_date: String(s.air_date).slice(0, 10), daysAgo };
  }
  return best && best.season > (notifiedSeason ?? 0) ? best : null;
}

const epKey = (season: number, episode: number) => season * 100_000 + episode;

/**
 * Episódio que saiu hoje ou nos últimos dias e ainda não foi avisado.
 * O TMDB demora a atualizar `last_episode_to_air`; por isso também vale o
 * `next_episode_to_air` guardado na verificação anterior, quando a data dele já chegou.
 */
export function episodeToAnnounce(
  candidates: Array<EpisodeRef | null | undefined>,
  notified: { season: number; episode: number } | undefined,
  now = Date.now(),
): AiredEpisode | null {
  let best: AiredEpisode | null = null;
  for (const c of candidates) {
    if (!c) continue;
    const season = Number(c.season_number);
    const episode = Number(c.episode_number);
    const daysAgo = recentlyAired(c.air_date, now);
    if (!Number.isInteger(season) || !Number.isInteger(episode) || season <= 0 || episode <= 0 || daysAgo === null) continue;
    if (!best || epKey(season, episode) > epKey(best.season, best.episode)) {
      best = { season, episode, air_date: String(c.air_date).slice(0, 10), name: typeof c.name === 'string' ? c.name : '', daysAgo };
    }
  }
  if (!best) return null;
  return notified && epKey(best.season, best.episode) <= epKey(notified.season, notified.episode) ? null : best;
}

export const episodeCode = (season: number, episode: number) =>
  `S${String(season).padStart(2, '0')}E${String(episode).padStart(2, '0')}`;
