import { Link } from "react-router-dom";
import { Check, Loader2, Share2, Trophy, User, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { getAvatarById } from "@/components/AvatarPickerDialog";
import { useOscarBoard, type OscarBoardParticipant } from "@/hooks/useOscarEvent";
import { oscarPath, pointsLabel } from "@/lib/oscarEvent";

function Avatar({ participant }: { participant: OscarBoardParticipant }) {
  const avatar = getAvatarById(participant.avatar_url ?? "");
  return avatar ? (
    <img src={avatar.src} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover" />
  ) : (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[hsl(var(--gala-bg))]">
      <User className="h-4 w-4 text-[hsl(var(--gala-line))]" aria-hidden="true" />
    </span>
  );
}

function name(p: OscarBoardParticipant) {
  return p.is_me ? "Você" : (p.username ?? "Amigo");
}

/** Bolão automático entre amigos do Meu Oscar. */
export function OscarFriendsBoard({ editionId, year }: { editionId: string; year: number }) {
  const board = useOscarBoard(editionId);

  const invite = async () => {
    const url = `${window.location.origin}${oscarPath(year)}`;
    const text = `Monte sua cédula do Meu Oscar ${year} no Gavetta e entre no meu bolão!`;
    try {
      if (navigator.share) {
        await navigator.share({ title: `Meu Oscar ${year}`, text, url });
        return;
      }
      await navigator.clipboard.writeText(`${text} ${url}`);
      toast.success("Convite copiado");
    } catch {
      // Compartilhamento cancelado pelo usuário.
    }
  };

  if (board.isLoading) {
    return (
      <div className="flex justify-center py-10" role="status">
        <Loader2 className="h-6 w-6 animate-spin text-[hsl(var(--gala-gold))]" />
        <span className="sr-only">Carregando bolão</span>
      </div>
    );
  }
  if (board.isError || !board.data) {
    return (
      <div className="py-10 text-center">
        <p className="gala-muted text-sm">Não conseguimos carregar o bolão agora.</p>
        <button className="gala-gold-btn mt-4 rounded-full px-5 py-2 text-sm font-semibold" onClick={() => board.refetch()}>Tentar de novo</button>
      </div>
    );
  }

  const { revealed, winners_marked: winners, participants } = board.data;
  const friends = participants.filter((p) => !p.is_me);

  return (
    <div className="space-y-5">
      <p className="gala-muted text-sm">
        {revealed
          ? "1 ponto por categoria certa. Empate: vence quem acertou mais nas categorias principais."
          : "Os palpites dos seus amigos aparecem na hora da cerimônia, quando as cédulas travam. Até lá, veja quem já está jogando."}
      </p>
      {revealed && winners === 0 && (
        <p className="gala-card rounded-md p-3 text-sm">Os vencedores aparecem aqui conforme forem anunciados.</p>
      )}

      {participants.length === 0 ? (
        <p className="gala-muted text-sm italic">Ninguém entrou no bolão ainda.</p>
      ) : (
        <ol className="space-y-2">
          {participants.map((p, index) => (
            <li key={`${p.username}-${index}`} className={`gala-card rounded-lg p-3 ${p.is_me ? "gala-selected" : ""}`}>
              <div className="flex items-center gap-3">
                {revealed && <span className="gala-serif w-6 text-center text-lg text-[hsl(var(--gala-gold))]">{index + 1}</span>}
                <Avatar participant={p} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{name(p)}</p>
                  <p className="gala-muted text-xs">
                    {revealed
                      ? `${p.major_points ?? 0} nas principais`
                      : p.completed
                        ? "Cédula completa"
                        : `${p.picks_count} ${p.picks_count === 1 ? "categoria escolhida" : "categorias escolhidas"}`}
                  </p>
                </div>
                {revealed && <span className="gala-serif text-base text-[hsl(var(--gala-gold))]">{pointsLabel(p.points ?? 0)}</span>}
              </div>
              {revealed && p.picks && p.picks.length > 0 && (
                <details className="mt-2">
                  <summary className="gala-muted cursor-pointer text-xs">Ver palpites</summary>
                  <ul className="mt-2 space-y-1">
                    {p.picks.map((pick) => (
                      <li key={pick.category_id} className="flex items-start gap-2 text-xs">
                        {pick.hit ? (
                          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[hsl(var(--gala-gold))]" aria-label="Acertou" />
                        ) : (
                          <span className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        )}
                        <span className="gala-muted w-32 shrink-0 truncate">{pick.category}</span>
                        <span className="min-w-0 flex-1 truncate">{pick.title}{pick.kind === "person" && pick.sub ? ` (${pick.sub})` : ""}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </li>
          ))}
        </ol>
      )}

      {friends.length === 0 && (
        <div className="gala-card rounded-lg p-4 text-center">
          <Trophy className="mx-auto h-6 w-6 text-[hsl(var(--gala-gold))]" aria-hidden="true" />
          <p className="mt-2 text-sm">Nenhum amigo seu entrou no bolão ainda.</p>
          <p className="gala-muted mt-1 text-xs">O bolão junta automaticamente os seus amigos do Gavetta que montaram a cédula.</p>
        </div>
      )}

      {!revealed && (
        <div className="flex flex-col gap-2 sm:flex-row">
          <button onClick={invite} className="gala-gold-btn flex flex-1 items-center justify-center gap-2 rounded-full py-2.5 text-sm font-semibold">
            <Share2 className="h-4 w-4" aria-hidden="true" />Chamar amigos
          </button>
          <Link to="/friends" className="gala-card flex flex-1 items-center justify-center gap-2 rounded-full py-2.5 text-sm">
            <UserPlus className="h-4 w-4" aria-hidden="true" />Adicionar amigos
          </Link>
        </div>
      )}
    </div>
  );
}
