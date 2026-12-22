import { Loader2, ShieldOff } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { resolveAvatarSrc } from "@/components/AvatarPickerDialog";
import { useBlocks } from "@/hooks/useBlocks";

export function BlockedUsersDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { blocked, blockedLoading, unblock } = useBlocks();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Pessoas bloqueadas</DialogTitle>
          <DialogDescription>Quem está aqui não te encontra na busca nem pode te enviar pedidos, indicações ou convites.</DialogDescription>
        </DialogHeader>
        {blockedLoading ? (
          <div className="flex justify-center py-6"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
        ) : blocked.length === 0 ? (
          <div className="flex flex-col items-center py-6 text-center text-sm text-muted-foreground">
            <ShieldOff className="mb-2 h-8 w-8 opacity-50" />
            Você não bloqueou ninguém.
          </div>
        ) : (
          <ul className="max-h-[60vh] space-y-2 overflow-y-auto">
            {blocked.map((person) => (
              <li key={person.id} className="flex items-center gap-3 rounded-lg border p-3">
                <Avatar className="h-10 w-10 flex-shrink-0">
                  <AvatarImage src={resolveAvatarSrc(person.avatar_url)} alt={person.username || ""} />
                  <AvatarFallback className="text-xs">{person.username?.slice(0, 2).toUpperCase() || "??"}</AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{person.username || "Usuário"}</p>
                  {person.handle && <p className="truncate text-xs text-muted-foreground">@{person.handle}</p>}
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="flex-shrink-0"
                  disabled={unblock.isPending && unblock.variables?.id === person.id}
                  onClick={() => unblock.mutate({ id: person.id, username: person.username })}
                >
                  Desbloquear
                </Button>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
