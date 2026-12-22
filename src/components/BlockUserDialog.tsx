import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useBlocks } from "@/hooks/useBlocks";

interface BlockUserDialogProps {
  target: { id: string; username?: string | null } | null;
  onOpenChange: (open: boolean) => void;
}

/** Confirmação de bloqueio, com o que acontece em linguagem simples. */
export function BlockUserDialog({ target, onOpenChange }: BlockUserDialogProps) {
  const { block } = useBlocks();
  const name = target?.username || "esta pessoa";
  return (
    <AlertDialog open={!!target} onOpenChange={onOpenChange}>
      <AlertDialogContent className="max-w-sm">
        <AlertDialogHeader>
          <AlertDialogTitle>Bloquear {name}?</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-2 text-sm text-muted-foreground">
              <p>Vocês deixam de ser amigos e um some da busca do outro. Ninguém poderá enviar pedido de amizade, indicação ou convite de gavetta para o outro.</p>
              <p>Ninguém recebe aviso do bloqueio. Você pode desbloquear quando quiser em Perfil › Pessoas bloqueadas.</p>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            onClick={() => { if (target) block.mutate(target); onOpenChange(false); }}
          >
            Bloquear
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
