import type { TMDBWatchProvidersResult } from "@/lib/tmdb";

export const STREAMING_SERVICES = [
  { id: 8, label: "Netflix" }, { id: 119, label: "Prime Video" },
  { id: 1899, label: "Max" }, { id: 337, label: "Disney+" },
  { id: 307, label: "Globoplay" }, { id: 350, label: "Apple TV+" },
  { id: 531, label: "Paramount+" }, { id: 11, label: "Mubi" },
  { id: 283, label: "Crunchyroll" },
];

export function isInMyStreamings(providers: TMDBWatchProvidersResult | null, ids: number[]) {
  return (providers?.flatrate || []).some(provider => ids.includes(provider.provider_id));
}

export interface StreamingArrival {
  production_id: string; title: string; provider_id: number; provider_name: string;
}
export function streamingArrivals(context: unknown): StreamingArrival[] {
  if (!context || typeof context !== "object" || !("arrivals" in context) || !Array.isArray(context.arrivals)) return [];
  return context.arrivals.filter((item): item is StreamingArrival => !!item && typeof item.production_id === "string" && typeof item.title === "string" && typeof item.provider_name === "string" && typeof item.provider_id === "number");
}