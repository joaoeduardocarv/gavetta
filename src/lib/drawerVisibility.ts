import { Globe, Lock, Users, type LucideIcon } from "lucide-react";
import { extractTmdbInfoFromId } from "@/lib/contentNormalizer";

export type DrawerVisibility = "private" | "friends" | "public";

export interface DrawerVisibilityOption {
  value: DrawerVisibility;
  label: string;
  description: string;
  icon: LucideIcon;
  /** Exige Gavetta+ para escolher (o servidor confere). */
  plusOnly: boolean;
}

export const DRAWER_VISIBILITY_OPTIONS: DrawerVisibilityOption[] = [
  { value: "private", label: "Só eu", description: "Só você e quem você convidar.", icon: Lock, plusOnly: false },
  { value: "friends", label: "Amigos", description: "Seus amigos veem esta gavetta.", icon: Users, plusOnly: false },
  { value: "public", label: "Pública", description: "Qualquer pessoa com o link vê, mesmo sem conta.", icon: Globe, plusOnly: true },
];

export const DEFAULT_DRAWER_VISIBILITY: DrawerVisibility = "friends";

/** Limite de convidados por gavetta (o servidor também confere). */
export const MAX_DRAWER_MEMBERS = 10;

export function toDrawerVisibility(value: string | null | undefined): DrawerVisibility {
  return value === "private" || value === "public" ? value : "friends";
}

export function drawerVisibilityOption(value: DrawerVisibility): DrawerVisibilityOption {
  return DRAWER_VISIBILITY_OPTIONS.find((o) => o.value === value) ?? DRAWER_VISIBILITY_OPTIONS[1];
}

export function drawerShareUrl(slug: string, origin: string = window.location.origin): string {
  return `${origin}/g/${slug}`;
}

/**
 * Mensagem amigável para erros das regras de gavetas. O servidor responde
 * "CODIGO: texto em português" (ex.: PREMIUM_REQUIRED, DRAWER_MEMBER_LIMIT).
 */
export function drawerRuleMessage(error: unknown, fallback = "Tente novamente."): string {
  const message =
    error && typeof error === "object" && "message" in error && typeof (error as { message: unknown }).message === "string"
      ? (error as { message: string }).message
      : "";
  const match = /^[A-Z_]+:\s*(.+)$/.exec(message);
  if (match) return match[1];
  return message || fallback;
}

/** Link da página pública do título (/m/:id para filmes, /s/:id para séries). */
export function titlePagePath(productionId: string): string | null {
  const info = extractTmdbInfoFromId(productionId);
  if (!info) return null;
  return info.mediaType === "tv" ? `/s/${info.tmdbId}` : `/m/${info.tmdbId}`;
}
