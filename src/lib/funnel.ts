/**
 * Marcos do funil de crescimento enviados ao GA4 (Fase 0 do plano de crescimento,
 * docs/crescimento.md). Só eventos de contagem, sem dados pessoais.
 *
 * - add_title: a pessoa guardou mais um título (qualquer gaveta, qualquer caminho).
 * - activation_5_titles: chegou a 5 títulos pela primeira vez. É a métrica principal
 *   do plano (quem chega a 5 títulos tende a voltar).
 */
export const ACTIVATION_TITLES = 5;

export type FunnelEvent = { name: "add_title"; params: { total: number } } | { name: "activation_5_titles"; params: { total: number } };

/** Compara a contagem anterior com a atual. `previous` é null na primeira carga (não conta como adição). */
export function funnelEvents(previous: number | null, current: number, alreadyActivated: boolean): FunnelEvent[] {
  if (previous === null || current <= previous) return [];
  const events: FunnelEvent[] = [{ name: "add_title", params: { total: current } }];
  if (!alreadyActivated && previous < ACTIVATION_TITLES && current >= ACTIVATION_TITLES) {
    events.push({ name: "activation_5_titles", params: { total: current } });
  }
  return events;
}

/** Link com origem marcada, para saber no GA4 quantas visitas vêm dos stories. */
export function withUtm(url: string, campaign: string, source = "instagram", medium = "story"): string {
  const u = new URL(url);
  u.searchParams.set("utm_source", source);
  u.searchParams.set("utm_medium", medium);
  u.searchParams.set("utm_campaign", campaign);
  return u.toString();
}
