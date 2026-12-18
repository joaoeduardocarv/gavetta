import { useEffect, useState } from "react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";

const CONFIRMATION_WORD = "EXCLUIR";

interface DeleteAccountDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted: () => void | Promise<void>;
}

async function readFunctionError(error: unknown): Promise<string | undefined> {
  try {
    const context = (error as { context?: { json?: () => Promise<{ message?: string }> } }).context;
    return (await context?.json?.())?.message;
  } catch {
    return undefined;
  }
}

export function DeleteAccountDialog({ open, onOpenChange, onDeleted }: DeleteAccountDialogProps) {
  const { toast } = useToast();
  const [confirmation, setConfirmation] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) setConfirmation("");
  }, [open]);

  const handleDelete = async () => {
    setLoading(true);
    const { error } = await supabase.functions.invoke("delete-account", {
      body: { confirm: CONFIRMATION_WORD },
    });
    if (error) {
      setLoading(false);
      toast({
        variant: "destructive",
        title: "Não foi possível excluir a conta",
        description: (await readFunctionError(error)) ?? "Tente novamente em alguns minutos.",
      });
      return;
    }
    toast({ title: "Conta excluída", description: "Seus dados foram removidos do Gavetta." });
    setLoading(false);
    onOpenChange(false);
    await onDeleted();
  };

  return (
    <AlertDialog open={open} onOpenChange={(next) => !loading && onOpenChange(next)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Excluir conta</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-2 text-sm text-muted-foreground">
              <p>
                Isso apaga de forma permanente seu perfil, suas gavettas, notas, episódios assistidos,
                amizades, recomendações e notificações. Não é possível desfazer.
              </p>
              <p>
                Se você assina o Gavetta+, a assinatura é cancelada antes e nenhuma nova cobrança será feita.
              </p>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="space-y-2">
          <Label htmlFor="delete-account-confirmation">
            Digite <span className="font-semibold">{CONFIRMATION_WORD}</span> para confirmar
          </Label>
          <Input
            id="delete-account-confirmation"
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            autoComplete="off"
            disabled={loading}
          />
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={loading}>Cancelar</AlertDialogCancel>
          <Button
            variant="destructive"
            onClick={handleDelete}
            disabled={loading || confirmation.trim() !== CONFIRMATION_WORD}
          >
            {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Excluir conta
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
