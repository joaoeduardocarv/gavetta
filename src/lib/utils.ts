import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Replaces %%YYYY-MM-DD%% markers in notification messages with relative dates
 * like "hoje", "amanhã", "em 2 dias", etc.
 */
export function formatRelativeDate(message: string): string {
  return message.replace(/%%(\d{4}-\d{2}-\d{2})%%/g, (_match, dateStr: string) => {
    const target = new Date(dateStr + 'T00:00:00');
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diffDays = Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

    if (diffDays < 0) return new Date(dateStr).toLocaleDateString('pt-BR');
    if (diffDays === 0) return 'hoje';
    if (diffDays === 1) return 'amanhã';
    if (diffDays <= 7) return `${diffDays} dias`;
    return new Date(dateStr).toLocaleDateString('pt-BR');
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
