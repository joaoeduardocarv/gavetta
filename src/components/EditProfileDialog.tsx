import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AtSign, Loader2, User } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { errorMessage } from "@/lib/utils";
import { cleanHandleInput, handleError, HANDLE_MAX } from "@/lib/handle";

export interface EditableProfile {
  username: string | null;
  handle: string | null;
}

interface EditProfileDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profile: EditableProfile;
  onSaved: (profile: EditableProfile) => void;
}

const NAME_RE = /^[\p{L}\p{N}_\-. ']+$/u;

export function EditProfileDialog({ open, onOpenChange, profile, onSaved }: EditProfileDialogProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [username, setUsername] = useState(profile.username ?? "");
  const [handle, setHandle] = useState(profile.handle ?? "");
  const [handleProblem, setHandleProblem] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Sempre parte do que está salvo no perfil (e não dos dados do login, que no
  // Google não têm o nome escolhido no Gavetta).
  useEffect(() => {
    if (!open) return;
    setUsername(profile.username ?? "");
    setHandle(profile.handle ?? "");
    setHandleProblem(null);
  }, [open, profile.username, profile.handle]);

  const handleSave = async () => {
    if (!user?.id) return;
    const name = username.trim();
    if (name.length < 2 || name.length > 50 || !NAME_RE.test(name)) {
      toast({ variant: "destructive", title: "Confira o nome", description: "Use de 2 a 50 caracteres: letras, números, espaços, _ - . e '." });
      return;
    }
    const nextHandle = cleanHandleInput(handle);
    const handleChanged = nextHandle !== (profile.handle ?? "").toLowerCase();
    const problem = handleChanged ? handleError(nextHandle) : null;
    if (problem) {
      setHandleProblem(problem);
      return;
    }

    setLoading(true);
    try {
      const changes: { username: string; handle?: string } = { username: name };
      if (handleChanged) changes.handle = nextHandle;
      const { error: profileError } = await supabase.from("profiles").update(changes).eq("id", user.id);
      if (profileError) {
        if (profileError.code === "23505") {
          setHandleProblem("Esse @ já está em uso. Escolha outro.");
          return;
        }
        throw profileError;
      }

      // Mantém os dados do login em dia; o perfil é a fonte da verdade.
      await supabase.auth.updateUser({ data: { username: name, ...(handleChanged ? { handle: nextHandle } : {}) } });

      onSaved({ username: name, handle: handleChanged ? nextHandle : profile.handle });
      toast({
        title: "Perfil atualizado!",
        description: handleChanged ? `Seu @ agora é @${nextHandle}. Use-o para entrar e para seus amigos te acharem.` : "Seu nome foi alterado.",
      });
      onOpenChange(false);
    } catch (err) {
      toast({ variant: "destructive", title: "Erro", description: errorMessage(err, "Não foi possível atualizar.") });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Editar Perfil</DialogTitle>
          <DialogDescription>Altere seu nome e seu @</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="edit-username">Nome</Label>
            <div className="relative">
              <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                id="edit-username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="pl-10"
                placeholder="Seu nome"
                maxLength={50}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="edit-handle">Seu @</Label>
            <div className="relative">
              <AtSign className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                id="edit-handle"
                value={handle}
                onChange={(e) => { setHandle(e.target.value); setHandleProblem(null); }}
                className="pl-10"
                placeholder="seu_arroba"
                maxLength={HANDLE_MAX + 1}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                aria-invalid={!!handleProblem}
                aria-describedby="edit-handle-help"
              />
            </div>
            <p id="edit-handle-help" className={handleProblem ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
              {handleProblem ?? "Seus amigos te encontram por ele, e você pode usá-lo para entrar. Letras sem acento, números e _."}
            </p>
          </div>

          <div className="space-y-2">
            <Label>Email</Label>
            <Input value={user?.email || ""} disabled className="text-muted-foreground" />
          </div>

          <Button onClick={handleSave} className="w-full" disabled={loading}>
            {loading && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
            Salvar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
