/**
 * Cache simples no aparelho (localStorage) para dados públicos que mudam devagar,
 * como Em Alta e notícias. Evita gastar a cota do GNews e chamadas ao TMDB a cada
 * visita à aba. Nunca guarde dados pessoais aqui.
 */
export async function cachedLocal<T>(key: string, ttlMs: number, load: () => Promise<T>, now = Date.now()): Promise<T> {
  const storageKey = `gavetta:cache:${key}`;
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      const entry = JSON.parse(raw) as { at: number; data: T };
      if (typeof entry?.at === "number" && now - entry.at < ttlMs) return entry.data;
    }
  } catch {
    // cache corrompido ou indisponível: segue para a rede
  }
  const data = await load();
  try {
    localStorage.setItem(storageKey, JSON.stringify({ at: now, data }));
  } catch {
    // sem espaço ou modo privado: tudo bem
  }
  return data;
}
