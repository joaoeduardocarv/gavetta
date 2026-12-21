/**
 * Regras do Meu Oscar como evento, espelhando o banco (migration 0043):
 * status controla quem vê; locks_at trava as cédulas sozinho na hora da
 * cerimônia; mode diz se é Esquenta (palpites livres) ou Valendo (indicados).
 */
export type OscarStatus = "draft" | "open" | "locked" | "finished";
export type OscarPhase = OscarStatus;

export interface OscarEdition {
  id: string;
  year: number;
  ceremony_date: string | null;
  mode: string;
  status: string;
  locks_at: string | null;
}

export const OSCAR_YEAR = 2027;
export const oscarPath = (year: number = OSCAR_YEAR) => `/meu-oscar-${year}`;

function toStatus(value: string): OscarStatus {
  return value === "open" || value === "locked" || value === "finished" ? value : "draft";
}

/** Fase efetiva: um evento "aberto" cuja hora de travar já passou está travado. */
export function oscarPhase(edition: Pick<OscarEdition, "status" | "locks_at">, now: number = Date.now()): OscarPhase {
  const status = toStatus(edition.status);
  if (status === "open" && edition.locks_at && new Date(edition.locks_at).getTime() <= now) return "locked";
  return status;
}

/** Dá para mexer na cédula? No rascunho só admin chega até aqui (o banco garante). */
export function canEditBallot(edition: Pick<OscarEdition, "status" | "locks_at">, now: number = Date.now()): boolean {
  if (edition.locks_at && new Date(edition.locks_at).getTime() <= now) return false;
  const phase = oscarPhase(edition, now);
  return phase === "open" || phase === "draft";
}

export const isOfficialMode = (edition: Pick<OscarEdition, "mode">) => edition.mode === "official";

/** Rótulo curto da fase, como aparece no app. */
export function oscarPhaseLabel(edition: Pick<OscarEdition, "status" | "locks_at" | "mode">, now: number = Date.now()): string {
  switch (oscarPhase(edition, now)) {
    case "draft":
      return "Prévia só sua";
    case "locked":
      return "Cédulas travadas";
    case "finished":
      return "Resultado";
    default:
      return isOfficialMode(edition) ? "Valendo" : "Esquenta";
  }
}

/** Chamada do atalho (Busca e Explorar). */
export function oscarEntryHint(edition: Pick<OscarEdition, "status" | "locks_at" | "mode">, now: number = Date.now()): string {
  switch (oscarPhase(edition, now)) {
    case "draft":
      return "Prévia só sua";
    case "locked":
      return "Cédulas travadas · acompanhe o bolão";
    case "finished":
      return "Veja o resultado do bolão";
    default:
      return isOfficialMode(edition) ? "Valendo: monte sua cédula" : "Esquenta: faça seus palpites";
  }
}

export function pointsLabel(points: number): string {
  return `${points} ${points === 1 ? "ponto" : "pontos"}`;
}
