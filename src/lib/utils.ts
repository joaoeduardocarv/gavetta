import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Troca os marcadores %%AAAA-MM-DD%% dos avisos por uma data relativa no fuso do
 * aparelho: "estreia em %%…%%" vira "estreia hoje", "estreia amanhã",
 * "estreia em 3 dias" ou "estreia em 20/12/2026".
 * A data é lida como dia do calendário (sem fuso), para não virar o dia anterior no Brasil.
 */
export function formatRelativeDate(message: string, now: Date = new Date()): string {
  return message.replace(/(\bem )?%%(\d{4})-(\d{2})-(\d{2})%%/g, (_match, em: string | undefined, y: string, m: string, d: string) => {
    const target = Date.UTC(Number(y), Number(m) - 1, Number(d));
    const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    const diffDays = Math.round((target - today) / 86_400_000);
    if (diffDays === 0) return "hoje";
    if (diffDays === 1) return "amanhã";
    if (diffDays > 1 && diffDays <= 7) return `em ${diffDays} dias`;
    return `${em ?? ""}${d}/${m}/${y}`;
  });
}

/**
 * Formats a duration in minutes into a readable string.
 * Examples: 125 -> "2h 5min", 45 -> "45min"
 */
export function formatRuntime(minutes: number | undefined | null): string | undefined {
  if (minutes === undefined || minutes === null || isNaN(minutes) || minutes <= 0) return undefined;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h > 0 && m > 0) return `${h}h ${m}min`;
  if (h > 0) return `${h}h`;
  return `${m}min`;
}

/** Mensagem legível de um erro desconhecido (Error, PostgrestError, string). */
export function errorMessage(error: unknown, fallback = "Tente novamente."): string {
  if (typeof error === "string" && error) return error;
  if (error && typeof error === "object" && "message" in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message) return message;
  }
  return fallback;
}

/** Código de erro do Postgres/PostgREST, quando houver (ex.: "23505"). */
export function errorCode(error: unknown): string | undefined {
  if (error && typeof error === "object" && "code" in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === "string" ? code : undefined;
  }
  return undefined;
}
