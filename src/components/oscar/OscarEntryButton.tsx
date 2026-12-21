import { Link } from "react-router-dom";
import { Trophy } from "lucide-react";
import { useOscarEdition } from "@/hooks/useOscarEvent";
import { oscarEntryHint, oscarPath } from "@/lib/oscarEvent";

/**
 * Atalho do evento Meu Oscar (Busca e aba Explorar). Só aparece quando a
 * edição está visível: em rascunho, apenas para admin (como prévia).
 */
export function OscarEntryButton({ className = "mb-6" }: { className?: string }) {
  const { data: edition } = useOscarEdition();
  if (!edition) return null;
  const title = `Meu Oscar ${edition.year}`;
  return (
    <Link
      to={oscarPath(edition.year)}
      className={`gala gala-frame flex w-full items-center gap-3 rounded-md px-4 py-3 ${className}`}
      aria-label={`Abrir ${title}`}
    >
      <Trophy className="h-5 w-5 shrink-0 text-[hsl(var(--gala-gold))]" aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className="gala-serif gala-gold-text block text-sm font-semibold tracking-wide">{title}</span>
        <span className="gala-muted block truncate text-xs">{oscarEntryHint(edition)}</span>
      </span>
      <span className="gala-muted shrink-0 text-[10px] uppercase tracking-widest">Evento</span>
    </Link>
  );
}
