/**
 * Carrega uma imagem para desenhar no canvas do story sem "sujar" o canvas
 * (baixa como blob, então toBlob/getImageData funcionam).
 * Antes: uma tentativa só, sem prazo — se o TMDB demorasse ou falhasse, o story
 * saía sem pôster. Agora: prazo de 8 s por tentativa e até 3 tentativas
 * (tamanho pedido, outro tamanho do TMDB, e por fim <img crossOrigin>).
 */
const TIMEOUT_MS = 8000;

function tmdbAlternate(url: string): string | null {
  const m = url.match(/^(https:\/\/image\.tmdb\.org\/t\/p\/)([a-z0-9]+)(\/.+)$/);
  if (!m) return null;
  return `${m[1]}${m[2] === "w342" ? "w500" : "w342"}${m[3]}`;
}

function decode(src: string, crossOrigin = false): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    if (crossOrigin) img.crossOrigin = "anonymous";
    const timer = setTimeout(() => resolve(null), TIMEOUT_MS);
    img.onload = () => { clearTimeout(timer); resolve(img); };
    img.onerror = () => { clearTimeout(timer); resolve(null); };
    img.src = src;
  });
}

async function viaBlob(url: string, fetchImpl: typeof fetch): Promise<HTMLImageElement | null> {
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = setTimeout(() => controller?.abort(), TIMEOUT_MS);
  try {
    const res = await fetchImpl(url, controller ? { signal: controller.signal } : undefined);
    if (!res.ok) return null;
    const blob = await res.blob();
    if (!blob.type.startsWith("image/") && blob.size === 0) return null;
    return await decode(URL.createObjectURL(blob));
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function loadStoryImage(url: string, fetchImpl: typeof fetch = fetch): Promise<HTMLImageElement | null> {
  if (!url || url.endsWith("/placeholder.svg")) return null;
  const first = await viaBlob(url, fetchImpl);
  if (first) return first;
  const alt = tmdbAlternate(url);
  if (alt) {
    const second = await viaBlob(alt, fetchImpl);
    if (second) return second;
  }
  return decode(url, true);
}
